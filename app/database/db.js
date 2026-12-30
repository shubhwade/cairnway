const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const Database = require("better-sqlite3");

const { loadReferenceData } = require("./reference");

// Tables whose rows belong to people. Their ids start at a random point, so two
// servers (or two Vercel instances) never hand out the same id.
const USER_TABLES = [
  "users", "student_profiles", "resumes", "portfolios", "admit_predictions",
  "scholarship_saves", "budget_logs", "loan_trackers", "emi_payments",
  "saved_universities", "saved_courses", "notifications", "user_shortlists",
  "crowdsourced_data_points", "community_posts", "community_comments", "community_votes",
];

function onVercel() {
  return Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
}

function getDbPath() {
  if (process.env.DB_PATH) {
    const raw = process.env.DB_PATH;
    if (raw === ":memory:") return raw;
    // Vercel can only write to its temporary folder.
    if (onVercel()) return path.join(os.tmpdir(), path.basename(raw));
    return path.isAbsolute(raw) ? raw : path.join(__dirname, "..", raw);
  }
  return onVercel() ? path.join(os.tmpdir(), "cairnway.db") : path.join(__dirname, "cairnway.db");
}

function randomiseIds(db) {
  const has = db.prepare("SELECT 1 FROM sqlite_sequence WHERE name = ?");
  const add = db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)");
  for (const table of USER_TABLES) {
    if (!has.get(table)) add.run(table, crypto.randomInt(2 ** 32, 2 ** 47));
  }
}

let singleton = null;

function getDB() {
  if (singleton) return singleton;

  const file = getDbPath();
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");
  db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  randomiseIds(db);
  loadReferenceData(db);

  singleton = db;
  return db;
}

function closeDB() {
  if (singleton) singleton.close();
  singleton = null;
}

module.exports = { getDB, getDbPath, closeDB, onVercel, USER_TABLES };
