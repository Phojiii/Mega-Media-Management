import sharp from "sharp";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
process.env.DATA_DIR = mkdtempSync(tmpdir() + "/media-demo-");
process.env.HOST = "127.0.0.1";
process.env.PORT = process.env.PORT || "3100";
delete process.env.SMTP_URL;
const { run, encode, transaction, db: dbRef } = await import("./db.js");
const { workflow } = await import("./workflow.js");
const password = encode("DemoOnly-2026!");
const users = ["Administrator", "Development", "Management"].map((role, i) => {
  const name = ["Qasim Bilal", "Ali Khan", "Sara Ahmed"][i];
  const id = run(
    "INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)",
    name,
    ["admin", "dev", "review"][i] + "@demo.test",
    password,
    role,
  );
  return { role, name, id };
});
const titles = [
  "Neon Nights Banner",
  "Summer Vibes",
  "Royal Crown Gift",
  "Sunset Festival",
  "Aurora Splash",
  "Ocean Beats",
  "Live Lounge",
  "Moonlight Party",
];
const palettes = [
  ["#191454", "#ff56c0", "#510fd2"],
  ["#158bdd", "#96eee7", "#ffd577"],
  ["#401477", "#a642f2", "#ffbf38"],
  ["#d94082", "#ffb146", "#94244c"],
  ["#193799", "#44ecdb", "#422abc"],
  ["#083770", "#3cbfff", "#01c4bc"],
];
const real = Date.now;
const start = real();
for (let i = 39; i >= 0; i--) {
  const [a, b, c] = palettes[i % 6];
  const svg = `<svg width="640" height="360" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="sun"><stop stop-color="white"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="640" height="360" fill="url(#a)"/><circle cx="320" cy="185" r="122" fill="url(#sun)"/>${i % 6 === 2 ? '<path fill="#ffcb42" stroke="#fff69a" stroke-width="14" d="M200 250L146 93L267 158L320 43L377 158L495 93L440 250ZM200 282H440"/><path fill="#fc634a" d="M320 130l30 47-30 46-30-46Z"/>' : Array.from({ length: 5 }, (_, j) => `<path d="M0 ${95 + j * 52} Q140 ${40 + j * 51} 290 ${221 + j * 30} T680 ${80 + j * 44} V360H0Z" opacity=".72" fill="${j % 2 ? c : a}" stroke="${b}" stroke-width="4"/>`).join("")}${Array.from({ length: 60 }, (_, k) => `<circle cx="${(k * 131) % 640}" cy="${(k * k * 53) % 190}" r="${k % 4}" fill="white" opacity=".75"/>`).join("")}</svg>`;
  const buffer = await sharp(Buffer.from(svg))
    .resize(300, 300)
    .png()
    .toBuffer();
  let t =
    start -
    (i < 6
      ? [12, 38, 74, 129, 210, 330][i] * 60000
      : (i - 5) * 27700000 + Math.sin(i) * 23000000);
  Date.now = () => Math.round(t);
  transaction(() => {
    const app = i % 2 ? "Mizvo Live" : "Mega Live";
    const b = {
      app,
      title: titles[i % 8] + (i >= 8 ? " " + i : ""),
      category: ["Frame", "Badge", "Seat"][i % 3],
      target: app + " Production",
    };
    const act = (actor, action, comment = "") =>
      workflow(
        users[actor],
        { ...b, action, comment },
        { buffer, mime: "image/png", width: 300, height: 300 },
      );
    b.asset = act(1, "save").id;
    b.version = b.asset;
    t += 60000;
    act(1, "submit");
    const result = [
      "",
      "Approved",
      "Published",
      "",
      "Revision required",
      "Rejected",
      "Published",
      "Approved",
    ][i % 8];
    if (result) {
      t += 300000;
      act(
        2,
        result === "Published" ? "Approved" : result,
        "Sample review for demo",
      );
    }
    if (result === "Published") {
      t += 60000;
      act(1, "start");
      b.deployment = lastDeploymentId();
      act(1, "Published", "Demo release");
    }
  });
}
function lastDeploymentId() {
  return dbRef.prepare("SELECT max(id) id FROM deployments").get().id;
}
Date.now = real;
console.log(
  "Demo only: admin@demo.test, dev@demo.test, review@demo.test / DemoOnly-2026!",
);
await import("./server.js");
