import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
process.env.DATA_DIR = mkdtempSync(tmpdir() + "/media-test-");
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";
process.env.NODE_ENV = "test";
delete process.env.SMTP_URL;
const { server } = await import("./server.js");
const { run, encode, one, db } = await import("./db.js");
const { validate } = await import("./media.js");
const password = "Test-password12";
const encoded = encode(password);
after(() => {
  server.close();
  db.close();
  rmSync(process.env.DATA_DIR, { recursive: true });
});
const cookies = {};
async function req(user, path, body, expected = 200) {
  const multi = body instanceof FormData;
  const r = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/" + path,
    {
      headers: {
        "X-Portal": "1",
        Cookie: cookies[user] || "",
        ...(!multi ? { "Content-Type": "application/json" } : {}),
      },
      method: body ? "POST" : "GET",
      body: multi ? body : JSON.stringify(body),
    },
  );
  if (path === "login")
    cookies[user] = r.headers.get("set-cookie")?.split(";")[0];
  if (r.status !== expected)
    assert.fail(
      path +
        " " +
        body?.action +
        " expected " +
        expected +
        " got " +
        r.status +
        " " +
        (await r.text()),
    );
  return r.headers.get("content-type").includes("json")
    ? r.json()
    : Buffer.from(await r.arrayBuffer());
}
const app = "Mega Live",
  target = app + " Production";
const image = await sharp({
  create: { width: 300, height: 300, channels: 3, background: "red" },
})
  .png()
  .toBuffer();
const gif = await sharp(image).gif().toBuffer();
function save(version, bytes = image) {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    title: "Banner",
    app,
    category: "Frame",
    ...(version ? { asset: 1, version } : {}),
  }))
    fd.set(k, v);
  if (bytes) fd.set("file", new Blob([bytes]), "test.png");
  return fd;
}
test("server enforces role, version, destination and deployment lock", async () => {
  await req("anon", "media/1", undefined, 401);
  for (const role of ["Administrator", "Development", "Management"]) {
    const email = role.toLowerCase() + "@test.local";
    run(
      "INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)",
      role,
      email,
      encoded,
      role,
    );
    await req(role, "login", { email, password });
  }
  const dev = "Development",
    admin = "Administrator",
    review = "Management";
  await req(dev, "admin", { action: "settings", app, target }, 403);
  await req(review, "save", save(), 403);
  await req(dev, "save", save(null, "fake"), 400);
  await req(dev, "save", save());
  for (const category of ["Invalid", "Room Frame - HOT", "Room Background"]) {
    for (const fd of [save(), save(1, null)]) {
      fd.set("category", category);
      // Still images are resized; animations must already be the exact size.
      if (fd.has("file")) fd.set("file", new Blob([gif]), "test.gif");
      await req(dev, "save", fd, 400);
    }
  }
  let version = 1;
  const act = (actor, action, status = 200, extra = {}) =>
    req(
      actor,
      "action",
      { asset: 1, version, app, target, action, ...extra },
      status,
    );
  assert.equal(
    (await req(dev, "media/1?poster=1")).toString("ascii", 8, 12),
    "WEBP",
  );
  await act(dev, "start", 403);
  await act(dev, "submit");
  await act(dev, "Approved", 403);
  await act(admin, "Approved", 403);
  await act(review, "Rejected", 400);
  await act(review, "Revision required", 400);
  await act(review, "Revision required", 200, { comment: "Change color" });
  await act(dev, "start", 403);
  await req(dev, "save", save(version, null));
  version++;
  await act(dev, "submit");
  await act(review, "Approved");
  await act(review, "Rejected", 403, { comment: "late" });
  await act(dev, "start", 409, { app: "Mizvo Live" });
  await act(dev, "start", 403, { target: "Mizvo Live Production" });
  await req(dev, "save", save(version));
  version++;
  await act(dev, "start", 409, { version: 2 });
  await act(dev, "start", 403);
  await act(dev, "submit");
  await act(dev, "start", 403);
  await act(review, "Approved");
  await act(review, "start", 403);
  await act(dev, "export", 403);
  await act(dev, "start");
  await req(dev, "save", save(version), 409);
  await act(dev, "Failed", 200, { deployment: 1, comment: "Transfer failed" });
  await act(dev, "start");
  await act(dev, "Published", 403, { deployment: 1, comment: "stale" });
  assert.deepEqual(await act(dev, "export", 200, { deployment: 2 }), image);
  await act(dev, "Published", 200, { deployment: 2, comment: "Release #12" });
  await act(dev, "start", 403);
  const data = await req(admin, "state");
  assert.deepEqual(
    data.versions.map((v) => v.status),
    ["Published", "Approved", "Revision required"],
  );
  assert.equal(data.versions[2].comment, "Change color");
  assert.equal(data.deployments.length, 2);
  assert.deepEqual(await req(review, "media/1"), image);
  assert.ok(data.events.some((e) => e.action === "Published" && e.seen === 0));
  assert.throws(() => run("DELETE FROM decisions"), /Immutable/);
  assert.throws(() => run("UPDATE audit SET detail=NULL"), /Immutable/);
  await req(admin, "admin", {
    id: 2,
    name: "Dev",
    email: "dev@test.local",
    role: dev,
    active: false,
  });
  await req(dev, "state", undefined, 401);
});
test("video upload containers", { skip: !process.env.TEST_VIDEO }, async () => {
  for (const ext of ["mp4", "mov", "webm"]) {
    const path = process.env.DATA_DIR + "/clip." + ext;
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=blue:s=64x64:d=1",
      path,
    ]);
    const { readFileSync } = await import("node:fs");
    const file = { originalname: path, buffer: readFileSync(path) };
    assert.match(await validate(file), /^video/);
    assert.ok(file.poster);
  }
});
import { categories, mismatch } from "./categories.js";
import { sample } from "./fixture.js";
test("exact category sizes and image formats", async () => {
  assert.equal(Object.keys(categories).length, 11);
  for (const [category, sizes] of Object.entries(categories))
    for (const [width, height] of sizes) {
      assert.equal(mismatch(category, { width, height }), undefined);
      assert.ok(mismatch(category, { width: width + 1, height }));
    }
  for (const width of [250, 500])
    assert.equal(
      mismatch("Room Frame - HOT", { width, height: width }),
      undefined,
    );
  for (const ext of ["jpg", "jpeg", "gif", "webp", "png", "svg", "svga"]) {
    const buffer =
      ext === "svga"
        ? await sample()
        : ext === "svg"
          ? Buffer.from(
              '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><circle r="100"/></svg>',
            )
          : await sharp(image).toFormat(ext).toBuffer();
    const file = { originalname: "asset." + ext, buffer };
    await validate(file);
    assert.equal(mismatch("Frame", file), undefined);
  }
  await assert.rejects(
    validate({ originalname: "old.svga", buffer: await sample("1.0") }),
  );
  for (const content of [
    "<script/>",
    '<image href="https://example.org/"/>',
    '<g onload="alert()"/>',
  ])
    await assert.rejects(
      validate({
        originalname: "bad.svg",
        buffer: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">' +
            content +
            "</svg>",
        ),
      }),
    );
});
test("still images are resized to the category size", async () => {
  for (const [ext, category, from, to] of [
    ["png", "Entry Strip", [800, 600], [300, 60]],
    ["jpg", "Room Background", [400, 300], [850, 1900]],
    ["webp", "Room Frame - HOT", [200, 120], [250, 250]],
    ["png", "Room Frame - HOT", [900, 900], [500, 500]],
  ]) {
    const file = {
      originalname: "asset." + ext,
      buffer: await sharp(image)
        .resize(...from, { fit: "fill" })
        .toFormat(ext)
        .toBuffer(),
    };
    await validate(file, category);
    const meta = await sharp(file.buffer).metadata();
    assert.deepEqual([meta.width, meta.height], to);
    assert.equal(mismatch(category, file), undefined);
  }
  const exact = { originalname: "asset.png", buffer: image };
  await validate(exact, "Frame");
  assert.equal(exact.buffer, image);
  const gif = {
    originalname: "asset.gif",
    buffer: await sharp(image).gif().toBuffer(),
  };
  await validate(gif, "Lucky Gift");
  assert.ok(mismatch("Lucky Gift", gif));
});
