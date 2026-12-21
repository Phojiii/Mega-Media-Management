import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
process.umask(0o077);
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
export const db = new DatabaseSync(dir + "/portal.db");
db.exec(`
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS roles(name TEXT PRIMARY KEY);
INSERT OR IGNORE INTO roles VALUES ('Administrator'),('Development'),('Management');
CREATE TABLE IF NOT EXISTS permissions(role TEXT REFERENCES roles, action TEXT, PRIMARY KEY(role,action));
INSERT OR IGNORE INTO permissions VALUES ('Administrator','manage'),('Administrator','write'),('Administrator','deploy'),('Development','write'),('Development','deploy'),('Management','review');
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL REFERENCES roles,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS apps(name TEXT PRIMARY KEY,target TEXT NOT NULL,enabled INTEGER DEFAULT 1);
INSERT OR IGNORE INTO apps(name,target) VALUES ('Mega Live','Mega Live Production'),('Mizvo Live','Mizvo Live Production');
CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY,app TEXT NOT NULL REFERENCES apps,current INTEGER NOT NULL DEFAULT 1,status TEXT NOT NULL CHECK(status IN ('Draft','Pending','Approved','Rejected','Revision required','Published')));
CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY,mime TEXT,hash TEXT,bytes BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS dimensions(file INTEGER PRIMARY KEY REFERENCES files,width INTEGER NOT NULL,height INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS posters(file INTEGER PRIMARY KEY REFERENCES files, image BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS versions(id INTEGER PRIMARY KEY,asset INTEGER REFERENCES assets,num INTEGER,title TEXT,category TEXT,description TEXT,notes TEXT,file INTEGER REFERENCES files,author INTEGER REFERENCES users,created INTEGER,UNIQUE(asset,num));
CREATE TABLE IF NOT EXISTS requests(version INTEGER PRIMARY KEY REFERENCES versions,actor INTEGER REFERENCES users,created INTEGER);
CREATE TABLE IF NOT EXISTS decisions(version INTEGER PRIMARY KEY REFERENCES requests,actor INTEGER REFERENCES users,result TEXT CHECK(result IN ('Approved','Rejected','Revision required')),comment TEXT,created INTEGER);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,version INTEGER REFERENCES versions,actor INTEGER REFERENCES users,body TEXT,created INTEGER);
CREATE TABLE IF NOT EXISTS deployments(id INTEGER PRIMARY KEY,version INTEGER REFERENCES decisions,target TEXT,actor INTEGER REFERENCES users,status TEXT,created INTEGER,finished INTEGER,reference TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS one_release ON deployments(version) WHERE status!='Failed';
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor INTEGER REFERENCES users,actorName TEXT,action TEXT,asset INTEGER REFERENCES assets,version INTEGER REFERENCES versions,detail TEXT,created INTEGER);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,event INTEGER REFERENCES audit,user INTEGER REFERENCES users,seen INTEGER DEFAULT 0);
`);
for (const table of [
  "files",
  "versions",
  "requests",
  "decisions",
  "comments",
  "audit",
])
  for (const op of ["UPDATE", "DELETE"])
    db.exec(
      `CREATE TRIGGER IF NOT EXISTS immutable_${table}_${op} BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'Immutable record'); END`,
    );
export const one = (sql, ...p) => db.prepare(sql).get(...p),
  all = (sql, ...p) => db.prepare(sql).all(...p),
  run = (sql, ...p) => db.prepare(sql).run(...p).lastInsertRowid;
export function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export const hash = (data) => createHash("sha256").update(data).digest("hex");
function derive(password, salt) {
  return scryptSync(password, salt, 64, { N: 131072, maxmem: 256 * 1024 ** 2 });
}
export function encode(password) {
  const salt = randomBytes(16).toString("hex");
  return salt + "." + derive(password, salt).toString("hex");
}
export function verify(password, stored) {
  const [salt, key] = stored.split(".");
  return timingSafeEqual(derive(password, salt), Buffer.from(key, "hex"));
}
