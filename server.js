import { extension } from "./categories.js";
import express from "express";
import multer from "multer";
import { randomBytes } from "node:crypto";
import { one, all, run, transaction, hash, verify, encode } from "./db.js";
import { validate, limit } from "./media.js";
import { allowed, workflow, admin, check, field, log } from "./workflow.js";
const app = express(),
  production = process.env.NODE_ENV === "production";
if (production && !process.env.ORIGIN?.startsWith("https://"))
  throw Error("Set HTTPS ORIGIN");
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    "Referrer-Policy": "no-referrer",
  });
  if (req.method !== "GET" && req.method !== "HEAD")
    check(
      req.get("X-Portal") === "1" &&
        (!req.get("origin") ||
          req.get("origin") ===
            (process.env.ORIGIN || "http://" + req.get("host"))),
    );
  next();
});
app.use(express.json({ limit: "16kb" }));
const session = (req) =>
  hash(req.headers.cookie?.match(/(?:^|; )portal=([a-f0-9]+)/)?.[1] || "");
const attempts = new Map();
setInterval(() => {
  attempts.clear();
  run("DELETE FROM sessions WHERE expires<?", Date.now());
}, 600000).unref();
app.post("/api/login", (req, res) => {
  const email = field(req.body.email).toLowerCase();
  for (const key of [req.ip, email]) {
    check(
      (attempts.get(key) || 0) < (key === email ? 8 : 50),
      "Too many attempts. Try again later.",
      429,
    );
    attempts.set(key, (attempts.get(key) || 0) + 1);
  }
  const u = one("SELECT * FROM users WHERE email=? AND active=1", email);
  check(
    u &&
      typeof req.body.password === "string" &&
      verify(req.body.password, u.password),
    "Invalid credentials",
    401,
  );
  attempts.delete(email);
  attempts.set(req.ip, attempts.get(req.ip) - 1);
  const token = randomBytes(32).toString("hex");
  transaction(() => {
    run(
      "INSERT INTO sessions VALUES(?,?,?)",
      hash(token),
      u.id,
      Date.now() + 28800000,
    );
    log(u, "Signed in");
  });
  res
    .cookie("portal", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: production,
      maxAge: 28800000,
    })
    .json({});
});
function auth(req) {
  const user = one(
    "SELECT id,name,email,role FROM users JOIN sessions ON user=id WHERE active=1 AND token=? AND expires>?",
    session(req),
    Date.now(),
  );
  check(user, "Sign in to continue", 401);
  return user;
}
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  req.user = auth(req);
  next();
});
app.post("/api/logout", (req, res) => {
  run("DELETE FROM sessions WHERE token=?", session(req));
  res.clearCookie("portal").json({});
});
app.post("/api/read", (req, res) => {
  run("UPDATE notifications SET seen=1 WHERE user=?", req.user.id);
  res.json({});
});
app.get("/api/state", (req, res) => {
  const user = req.user,
    manage = allowed(user, "manage");
  res.json(
    transaction(() => ({
      user,
      permissions: all("SELECT * FROM permissions"),
      apps: all("SELECT * FROM apps"),
      limit,
      users: manage ? all("SELECT id,name,email,role,active FROM users") : [],
      versions: all(
        `SELECT v.*,EXISTS(SELECT 1 FROM posters WHERE posters.file=v.file) AS poster,sz.width,sz.height,f.mime,f.hash,length(f.bytes) size,u.name,a.app,a.current,CASE WHEN a.current=v.num THEN a.status ELSE coalesce(d.result,CASE WHEN r.version IS NULL THEN 'Draft' ELSE 'Superseded' END) END status,d.comment,d.created decided,m.name reviewer,r.created submitted,s.name submitter FROM versions v JOIN assets a ON a.id=v.asset JOIN users u ON u.id=v.author JOIN files f ON f.id=v.file LEFT JOIN dimensions sz ON sz.file=v.file LEFT JOIN requests r ON r.version=v.id LEFT JOIN users s ON s.id=r.actor LEFT JOIN decisions d ON d.version=v.id LEFT JOIN users m ON m.id=d.actor ORDER BY v.id DESC`,
      ),
      events: all(
        `SELECT e.*,v.title,v.num,a.app,n.seen FROM audit e LEFT JOIN versions v ON v.id=e.version LEFT JOIN assets a ON a.id=e.asset LEFT JOIN notifications n ON n.event=e.id AND n.user=? WHERE e.asset IS NOT NULL OR ? ORDER BY e.id DESC`,
        user.id,
        +manage,
      ),
      deployments: all(
        "SELECT d.*,u.name FROM deployments d JOIN users u ON u.id=d.actor ORDER BY d.id DESC",
      ),
    })),
  );
});
app.get("/api/media/:id", (req, res) => {
  if (req.query.poster === "1") {
    const poster = one(
      "SELECT image FROM posters p JOIN versions v ON p.file=v.file WHERE v.id=?",
      req.params.id,
    );
    check(poster, "No preview", 404);
    return res.type("image/webp").send(Buffer.from(poster.image));
  }
  const f = one(
    "SELECT mime,bytes FROM files JOIN versions ON file=files.id WHERE versions.id=?",
    req.params.id,
  );
  check(f, "Missing file", 404);
  const data = Buffer.from(f.bytes),
    range = req.range(data.length);
  if (f.mime === "image/svg+xml")
    res.set(
      "Content-Security-Policy",
      "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    );
  res.type(f.mime).set("Accept-Ranges", "bytes");
  if (range === -1) return res.status(416).end();
  if (Array.isArray(range)) {
    const { start, end } = range[0];
    return res
      .status(206)
      .set("Content-Range", `bytes ${start}-${end}/${data.length}`)
      .send(data.subarray(start, end + 1));
  }
  res.send(data);
});
app.post("/api/admin", (req, res) => {
  check(allowed(req.user, "manage"));
  const b = req.body;
  if (b.password)
    check(
      typeof b.password === "string" &&
        b.password.length >= 12 &&
        b.password.length <= 128,
      "Use 12–128 characters",
      400,
    );
  const password = b.password ? encode(b.password) : null;
  transaction(() => admin(auth(req), b, password));
  res.json({});
});
const upload = multer({
  limits: { fileSize: limit, files: 1, fields: 12, fieldSize: 16000 },
}).single("file");
app.post(
  "/api/save",
  (req, res, next) => {
    check(allowed(req.user, "write"));
    next();
  },
  upload,
  async (req, res) => {
    if (req.file)
      try {
        req.file.mime = await validate(req.file, req.body.category);
      } catch {
        check(
          false,
          "Invalid or unsupported file. Use SVGA 2.x, static self-contained SVG, GIF, WEBP, WEBM, MOV, MP4, PNG, JPG or JPEG.",
          400,
        );
      }
    const b = req.body;
    res.json(
      transaction(() =>
        workflow(
          auth(req),
          { ...b, action: "save", version: Number(b.version) || null },
          req.file,
        ),
      ),
    );
  },
);
app.post("/api/action", (req, res) => {
  check(req.body.action !== "save");
  const result = transaction(() => workflow(auth(req), req.body));
  if (result.bytes)
    return res
      .type(result.mime)
      .attachment("release." + extension(result.mime))
      .send(Buffer.from(result.bytes));
  res.json(result);
});
app.get("/svga-worker.js", (req, res, next) => {
  res.set(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'unsafe-eval'; connect-src 'self' blob:; frame-ancestors 'none'",
  );
  next();
});
app.use(express.static("dist"));
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.message });
  if (!err.status) console.error(err.code || err.name);
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : "Request failed" });
});
export const server = app.listen(
  Number(process.env.PORT ?? 3000),
  process.env.HOST || "127.0.0.1",
  () => console.log("Portal listening on port", server.address().port),
);
