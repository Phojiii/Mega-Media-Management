import { mismatch } from "./categories.js";
import { one, all, run, hash } from "./db.js";
import nodemailer from "nodemailer";
export function check(ok, message = "Permission denied", status = 403) {
  if (!ok) throw Object.assign(Error(message), { status });
}
export function field(value, max = 200, required = true) {
  const s = typeof value === "string" ? value.trim() : "";
  check(
    (!required || s) && s.length <= max,
    "Check required fields and text lengths",
    400,
  );
  return s;
}
export const allowed = (user, action) =>
  !!one(
    "SELECT 1 FROM permissions WHERE role=? AND action=?",
    user.role,
    action,
  );
const mail =
  process.env.SMTP_URL && nodemailer.createTransport(process.env.SMTP_URL);
export function log(
  u,
  action,
  detail = "",
  asset = null,
  version = null,
  notify = false,
) {
  const id = run(
    "INSERT INTO audit(actor,actorName,action,asset,version,detail,created) VALUES(?,?,?,?,?,?,?)",
    u.id,
    u.name,
    action,
    asset,
    version,
    detail,
    Date.now(),
  );
  if (notify) {
    run(
      "INSERT INTO notifications(event,user) SELECT ?,id FROM users WHERE active=1",
      id,
    );
    if (mail)
      setImmediate(async () => {
        for (const { email } of all(
          "SELECT email FROM users JOIN notifications ON users.id=notifications.user WHERE event=?",
          id,
        ))
          try {
            await mail.sendMail({
              from: process.env.MAIL_FROM,
              to: email,
              subject: "Media Portal • " + action,
              text:
                action +
                " • Asset #" +
                asset +
                "\nSign in to review the activity.",
            });
          } catch {
            console.error("Notification delivery failed", id);
          }
      });
  }
}
export function admin(u, b, password) {
  check(allowed(u, "manage"));
  if (b.action === "settings") {
    const target = field(b.target);
    check(
      !one(
        "SELECT 1 FROM apps WHERE name!=? AND lower(target)=lower(?)",
        b.app,
        target,
      ),
      "Use separate destinations for each application",
      409,
    );
    check(one("SELECT 1 FROM apps WHERE name=?", b.app));
    check(
      !one(
        "SELECT 1 FROM deployments d JOIN versions v ON v.id=d.version JOIN assets a ON a.id=v.asset WHERE a.app=? AND d.status='In progress'",
        b.app,
      ),
      "Finish active deployments first",
      409,
    );
    run(
      "UPDATE apps SET target=?,enabled=? WHERE name=?",
      target,
      +!!b.enabled,
      b.app,
    );
    log(
      u,
      "Updated deployment settings",
      b.app + " • " + target + (b.enabled ? " enabled" : " disabled"),
    );
    return;
  }
  const name = field(b.name),
    email = field(b.email).toLowerCase(),
    role = field(b.role);
  check(
    /^\S+@\S+\.\S+$/.test(email) &&
      one("SELECT 1 FROM roles WHERE name=?", role),
    "Invalid email or role",
    400,
  );
  check(
    !one("SELECT 1 FROM users WHERE email=? AND id!=?", email, b.id || 0),
    "Email already in use",
    409,
  );
  let before = "";
  if (b.id) {
    const old = one("SELECT * FROM users WHERE id=?", b.id);
    check(old && old.id !== u.id);
    before =
      old.email +
      " (" +
      old.role +
      ", " +
      (old.active ? "active" : "disabled") +
      ") → ";
    run(
      "UPDATE users SET name=?,email=?,role=?,active=?,password=? WHERE id=?",
      name,
      email,
      role,
      +!!b.active,
      password || old.password,
      b.id,
    );
    run("DELETE FROM sessions WHERE user=?", b.id);
  } else {
    check(password, "Password required", 400);
    run(
      "INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)",
      name,
      email,
      password,
      role,
    );
  }
  log(
    u,
    b.id ? "Updated user" : "Created user",
    before +
      email +
      " • " +
      name +
      " • " +
      role +
      (b.id && !b.active ? " disabled" : " active") +
      (password ? " • password set" : ""),
  );
}
const conflict = "The record changed. Refresh and try again.";
export function workflow(u, b, file) {
  const action = b.action,
    now = Date.now();
  let id = Number(b.asset || 0);
  if (!id) {
    check(
      action === "save" &&
        allowed(u, "write") &&
        one("SELECT 1 FROM apps WHERE name=?", b.app),
    );
    id = run("INSERT INTO assets(app,status) VALUES(?,'Draft')", b.app);
  }
  const a = one(
    "SELECT a.*,v.id AS version,v.file,v.title,v.category,p.target,p.enabled FROM assets a JOIN apps p ON p.name=a.app LEFT JOIN versions v ON v.asset=a.id AND v.num=a.current WHERE a.id=?",
    id,
  );
  check(
    a && a.app === b.app && a.version === (b.version ?? null),
    conflict,
    409,
  );
  const event = (label, detail = "", notify = true) =>
    log(u, label, detail, id, a.version, notify);
  const status = (s) => run("UPDATE assets SET status=? WHERE id=?", s, id);
  const active = one(
    "SELECT * FROM deployments WHERE version=? AND status='In progress'",
    a.version,
  );
  if (action === "save") {
    check(allowed(u, "write"));
    check(!active, "Finish deployment before editing", 409);
    check(file || a.file, "Select a file", 400);
    const error = mismatch(
      b.category,
      file || one("SELECT * FROM dimensions WHERE file=?", a.file),
    );
    check(!error, error, 400);
    const num = a.version ? a.current + 1 : 1;
    const ref = file
      ? run(
          "INSERT INTO files(mime,hash,bytes) VALUES(?,?,?)",
          file.mime,
          hash(file.buffer),
          file.buffer,
        )
      : a.file;
    if (file)
      run("INSERT INTO dimensions VALUES(?,?,?)", ref, file.width, file.height);
    if (file?.poster) run("INSERT INTO posters VALUES(?,?)", ref, file.poster);
    const notes = field(b.notes, 2000, false);
    const version = run(
      "INSERT INTO versions(asset,num,title,category,description,notes,file,author,created) VALUES(?,?,?,?,?,?,?,?,?)",
      id,
      num,
      field(b.title),
      field(b.category, 80),
      field(b.description, 3000, false),
      notes,
      ref,
      u.id,
      now,
    );
    run("UPDATE assets SET current=?,status='Draft' WHERE id=?", num, id);
    log(
      u,
      num === 1 ? "Uploaded media" : "Created revision",
      notes,
      id,
      version,
    );
    return { id, version };
  }
  check(a.version);
  if (["submit", "Approved", "start", "export", "Published"].includes(action)) {
    const error = mismatch(
      a.category,
      one("SELECT * FROM dimensions WHERE file=?", a.file),
    );
    check(!error, error, 400);
  }
  const comment = field(
    b.comment,
    2000,
    [
      "Rejected",
      "Revision required",
      "comment",
      "Published",
      "Failed",
    ].includes(action),
  );
  if (action === "submit") {
    check(allowed(u, "write") && a.status === "Draft");
    run("INSERT INTO requests VALUES(?,?,?)", a.version, u.id, now);
    status("Pending");
    event(
      a.current === 1 ? "Submitted for approval" : "Resubmitted for approval",
    );
  } else if (action === "comment") {
    run(
      "INSERT INTO comments(version,actor,body,created) VALUES(?,?,?,?)",
      a.version,
      u.id,
      comment,
      now,
    );
    event("Commented", comment);
  } else if (["Approved", "Rejected", "Revision required"].includes(action)) {
    check(allowed(u, "review") && a.status === "Pending");
    run(
      "INSERT INTO decisions VALUES(?,?,?,?,?)",
      a.version,
      u.id,
      action,
      comment,
      now,
    );
    status(action);
    event(action, comment);
  } else {
    check(
      allowed(u, "deploy") &&
        a.enabled &&
        a.status === "Approved" &&
        b.target === a.target &&
        one(
          "SELECT 1 FROM decisions WHERE version=? AND result='Approved'",
          a.version,
        ),
      "Current version, target and management approval required",
      403,
    );
    if (action === "start") {
      check(!active, conflict, 409);
      run(
        "INSERT INTO deployments(version,target,actor,status,created) VALUES(?,?,?,'In progress',?)",
        a.version,
        a.target,
        u.id,
        now,
      );
      event("Started deployment", a.target);
    } else {
      check(
        active &&
          active.id === b.deployment &&
          (active.actor === u.id || allowed(u, "manage")),
      );
      if (action === "export") {
        const f = one("SELECT * FROM files WHERE id=?", a.file);
        check(hash(f.bytes) === f.hash, "File integrity check failed", 409);
        event("Downloaded deployment file", f.hash, false);
        return f;
      }
      check(["Published", "Failed"].includes(action));
      run(
        "UPDATE deployments SET status=?,finished=?,reference=? WHERE id=?",
        action,
        now,
        comment,
        active.id,
      );
      if (action === "Published") status(action);
      event(
        action === "Published" ? "Published" : "Deployment failed",
        a.target + " • " + comment,
      );
    }
  }
  return { id };
}
