/**
 * Durable copies of people's data for hosts without a permanent disk.
 *
 * SQLite stays the working database. On Vercel its file lives in a temporary
 * folder, so with a Redis REST store connected (Upstash, from Vercel's Storage
 * tab) each person's rows are saved as one snapshot after every change and
 * loaded again on whichever instance serves their next request. Without a
 * store nothing here runs, and a server with a real disk does not need it.
 */
const crypto = require("crypto");
const { getDB } = require("../database/db");

const PREFIX = "cairnway:";

// Child rows must follow their parents: snapshots are restored in this order.
const OWNED = [
  ["users", "id = ?"],
  ["student_profiles", "user_id = ?"],
  ["resumes", "user_id = ?"],
  ["portfolios", "user_id = ?"],
  ["admit_predictions", "user_id = ?"],
  ["scholarship_saves", "user_id = ?"],
  ["budget_logs", "user_id = ?"],
  ["loan_trackers", "user_id = ?"],
  ["emi_payments", "loan_tracker_id IN (SELECT id FROM loan_trackers WHERE user_id = ?)"],
  ["saved_universities", "user_id = ?"],
  ["saved_courses", "user_id = ?"],
  ["notifications", "user_id = ?"],
  ["user_shortlists", "user_id = ?"],
];

const versions = new Map(); // user id -> version this instance holds

function config() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

const enabled = () => Boolean(config());

async function command(...args) {
  const { url, token } = config();
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args.map(String)),
    signal: AbortSignal.timeout(5000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) throw new Error(`Store refused ${args[0]}: ${body.error || response.status}`);
  return body.result;
}

const userKey = (id) => `${PREFIX}user:${id}`;
const emailKey = (email) => `${PREFIX}email:${crypto.createHash("sha256").update(email).digest("hex")}`;

function columnsOf(db, table) {
  return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
}

function insertRows(db, table, rows) {
  const known = columnsOf(db, table);
  for (const row of rows || []) {
    const keys = Object.keys(row).filter((k) => known.has(k));
    db.prepare(
      `INSERT OR REPLACE INTO ${table} (${keys.join(",")}) VALUES (${keys.map((k) => `@${k}`).join(",")})`,
    ).run(row);
  }
}

function deleteOwned(db, userId) {
  for (const [table, where] of [...OWNED].reverse()) db.prepare(`DELETE FROM ${table} WHERE ${where}`).run(userId);
}

/** Make this instance's rows for one person match the stored snapshot. */
async function pullUser(userId) {
  if (!enabled() || !userId) return;
  const version = await command("HGET", userKey(userId), "version");
  const db = getDB();
  if (!version) {
    // Deleted elsewhere, or never saved: only a local-only row of ours may stay.
    if (versions.delete(userId)) db.transaction(() => deleteOwned(db, userId))();
    return;
  }
  const held = db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId);
  if (held && versions.get(userId) === version) return;
  const [data, current] = await command("HMGET", userKey(userId), "data", "version");
  const tables = JSON.parse(data);
  db.transaction(() => {
    deleteOwned(db, userId);
    for (const [table] of OWNED) insertRows(db, table, tables[table]);
  })();
  versions.set(userId, current);
}

async function pushUser(userId) {
  if (!enabled() || !userId) return;
  const db = getDB();
  const tables = Object.fromEntries(
    OWNED.map(([table, where]) => [table, db.prepare(`SELECT * FROM ${table} WHERE ${where}`).all(userId)]),
  );
  if (!tables.users.length) return;
  const version = crypto.randomUUID();
  await command("HSET", userKey(userId), "data", JSON.stringify(tables), "version", version);
  versions.set(userId, version);
}

async function pullByEmail(email) {
  if (!enabled()) return;
  const id = await command("GET", emailKey(email));
  if (id) await pullUser(Number(id));
}

/** True when this email is free, or already belongs to this user id. */
async function claimEmail(email, userId) {
  if (!enabled()) return true;
  if (await command("SET", emailKey(email), userId, "NX")) return true;
  return Number(await command("GET", emailKey(email))) === userId;
}

async function removeUser(userId, email) {
  if (!enabled()) return;
  await command("DEL", userKey(userId), emailKey(email));
  versions.delete(userId);
}

// Shared rows: community posts (with replies and votes) and course outcomes.

function postBundle(db, id) {
  return {
    community_posts: db.prepare("SELECT * FROM community_posts WHERE id = ?").all(id),
    community_comments: db.prepare("SELECT * FROM community_comments WHERE post_id = ?").all(id),
    community_votes: db.prepare("SELECT * FROM community_votes WHERE post_id = ?").all(id),
  };
}

async function pushPost(id) {
  if (!enabled()) return;
  const bundle = postBundle(getDB(), id);
  if (bundle.community_posts.length) await command("HSET", `${PREFIX}posts`, id, JSON.stringify(bundle));
  else await command("HDEL", `${PREFIX}posts`, id);
}

async function pullPosts() {
  if (!enabled()) return;
  const flat = (await command("HGETALL", `${PREFIX}posts`)) || [];
  const db = getDB();
  db.transaction(() => {
    db.exec("DELETE FROM community_votes; DELETE FROM community_comments; DELETE FROM community_posts;");
    for (let i = 1; i < flat.length; i += 2) {
      const bundle = JSON.parse(flat[i]);
      for (const table of ["community_posts", "community_comments", "community_votes"]) insertRows(db, table, bundle[table]);
    }
  })();
}

async function pushOutcome(row) {
  if (enabled()) await command("HSET", `${PREFIX}outcomes:${row.course_id}`, row.id, JSON.stringify(row));
}

async function pullOutcomes(courseId) {
  if (!enabled()) return;
  const flat = (await command("HGETALL", `${PREFIX}outcomes:${courseId}`)) || [];
  const rows = flat.filter((_, i) => i % 2).map((text) => JSON.parse(text));
  const db = getDB();
  db.transaction(() => insertRows(db, "crowdsourced_data_points", rows))();
}

/**
 * Express middleware. Before a signed-in request it loads the person's latest
 * snapshot; after a request that may have changed something it saves a new one
 * before the reply leaves, so a "saved" answer means saved.
 */
function syncUser(req, res, next) {
  if (!enabled()) return next();

  const end = res.end.bind(res);
  res.end = (...args) => {
    const changed = !["GET", "HEAD", "OPTIONS"].includes(req.method) || res.locals.saveUser;
    const userId = res.locals.saveUser || req.session?.userId;
    if (!changed || !userId || res.statusCode >= 400) return end(...args);
    pushUser(userId)
      .then(() => end(...args))
      .catch((err) => {
        console.error("Could not save to the durable store:", err.message);
        versions.delete(userId);
        const body = JSON.stringify({ error: "Your change could not be saved. Please try again." });
        res.statusCode = 503;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Length", Buffer.byteLength(body));
        res.removeHeader("ETag");
        end(body);
      });
    return res;
  };

  pullUser(req.session?.userId).then(() => next(), next);
}

module.exports = {
  enabled, syncUser, pullUser, pushUser, pullByEmail, claimEmail, removeUser,
  pullPosts, pushPost, pullOutcomes, pushOutcome, deleteOwned, OWNED,
};
