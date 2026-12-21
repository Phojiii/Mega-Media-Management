import { one, run, encode, transaction } from "./db.js";
const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
if (
  !/^\S+@\S+\.\S+$/.test(ADMIN_EMAIL) ||
  !(ADMIN_PASSWORD?.length >= 12 && ADMIN_PASSWORD.length <= 128)
)
  throw Error("Set ADMIN_EMAIL and a 12–128 character ADMIN_PASSWORD");
transaction(() => {
  if (one("SELECT id FROM users")) throw Error("Already initialized");
  const id = run(
    "INSERT INTO users(name,email,password,role) VALUES(?,?,?,'Administrator')",
    ADMIN_NAME || "Administrator",
    ADMIN_EMAIL.toLowerCase(),
    encode(ADMIN_PASSWORD),
  );
  run(
    "INSERT INTO audit(actor,actorName,action,created) VALUES(?,?,'Initialized portal',?)",
    id,
    ADMIN_NAME || "Administrator",
    Date.now(),
  );
});
