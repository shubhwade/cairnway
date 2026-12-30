/**
 * Durable copies of people's data for hosts without a permanent disk.
 *
 * SQLite stays the working database. On Vercel its file lives in a temporary
 * folder, so with a Redis REST store connected (Upstash, from Vercel's Storage
 * tab) each person's rows are saved as one snapshot after every change and
 * loaded again on whichever instance serves their next request. A server with
 * a real disk does not need it. Without a store, app/lib/carry.js steps in.
 */
const crypto = require("crypto");
const { getDB } = require("../database/db");
const { tidy } = require("./config");
const { UserError } = require("./errors");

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

// Without a store there is nowhere to share posts, so your own travel with you.
const OWN_POSTS = "post_id IN (SELECT id FROM community_posts WHERE user_id = ?)";
const CARRIED = [...OWNED, ["community_posts", "user_id = ?"], ["community_comments", OWN_POSTS], ["community_votes", OWN_POSTS]];

const versions = new Map(); // user id -> version this instance holds

/** Vercel lets you put a prefix before the names it adds, such as STORAGE_KV_REST_API_URL. */
const setting = (name) => process.env[name] || process.env[Object.keys(process.env).find((k) => k.endsWith(`_${name}`) && process.env[k])];

const ADVICE = "Copy both values from the REST part of your database's page at Upstash, then redeploy.";

/** The connection, or what is wrong with the settings. Both are empty when nothing is set. */
function settings() {
  const url = tidy(setting("KV_REST_API_URL") || process.env.UPSTASH_REDIS_REST_URL).replace(/\/+$/, "");
  const token = tidy(setting("KV_REST_API_TOKEN") || process.env.UPSTASH_REDIS_REST_TOKEN);
  if (!url && !token) return {};
  if (!url) return { problem: `KV_REST_API_URL is empty. ${ADVICE}` };
  if (!token) return { problem: `KV_REST_API_TOKEN is empty. ${ADVICE}` };
  if (/rediss?:\/\//.test(url)) return { problem: `KV_REST_API_URL holds a redis:// address. It must be the one that starts with https://. ${ADVICE}` };
  if (/\s|:\/\//.test(token)) return { problem: `KV_REST_API_TOKEN holds an address or a command, not a token. ${ADVICE}` };
  // The console shows the endpoint without https:// in front.
  const full = /^https?:\/\//.test(url) ? url : `https://${url}`;
  if (!URL.canParse(full) || /\s/.test(url)) return { problem: `KV_REST_API_URL is not a web address. ${ADVICE}` };
  return { connection: { url: full, token } };
}

const enabled = () => Boolean(settings().connection);

class StoreError extends UserError {
  constructor(problem) {
    super("This site cannot reach its account database right now, so nothing was saved. Please try again in a minute.", 503);
    this.problem = problem;
  }
}

/** Turns a refusal into something the site's owner can act on. It never repeats the token. */
function explain(status, text) {
  if (/NOPERM|READONLY|read.?only/i.test(text)) return `The database accepts reads but not changes, so this is its read-only token. Use the standard token as KV_REST_API_TOKEN. ${ADVICE}`;
  if (status === 401 || status === 403 || /WRONGPASS|unauthorized/i.test(text)) return `The database refused KV_REST_API_TOKEN. ${ADVICE}`;
  if (status === 404) return `KV_REST_API_URL does not lead to a database. ${ADVICE}`;
  return `The database answered with an error (${status}).`;
}

async function command(...args) {
  const { url, token } = settings().connection;
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args.map(String)),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    const problem = err.name === "TimeoutError" ? "The database did not answer in time." : `Nothing answered at KV_REST_API_URL. Check that the database still exists. ${ADVICE}`;
    console.error(`Store: ${problem} (${err.cause?.code || err.name})`);
    throw new StoreError(problem);
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body && !body.error && "result" in body) return body.result;
  const problem = body || !response.ok ? explain(response.status, String(body?.error || "")) : `KV_REST_API_URL answers, but not as a database. ${ADVICE}`;
  console.error(`Store refused ${args[0]}: ${problem}`);
  throw new StoreError(problem);
}

let checked = { until: 0 };
/** Tries a real write, because a read-only token passes any other test. Null when all is well. */
async function problem() {
  const found = settings();
  if (!found.connection) return found.problem || null;
  const same = checked.url === found.connection.url && checked.token === found.connection.token;
  if (!same || checked.until < Date.now()) {
    const result = command("SET", `${PREFIX}check`, "1", "EX", "60").then(() => null, (err) => err.problem);
    checked = { ...found.connection, until: Date.now() + 10000, result };
  }
  return checked.result;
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

function deleteOwned(db, userId, list = OWNED) {
  for (const [table, where] of [...list].reverse()) db.prepare(`DELETE FROM ${table} WHERE ${where}`).run(userId);
}

const rowsOf = (db, userId, list) =>
  Object.fromEntries(list.map(([table, where]) => [table, db.prepare(`SELECT * FROM ${table} WHERE ${where}`).all(userId)]));

/** Everything one person's browser needs to carry. */
const snapshot = (db, userId) => rowsOf(db, userId, CARRIED);

function restore(db, tables) {
  const [user] = tables.users;
  db.transaction(() => {
    // Another browser may have used the same address on this server.
    const other = db.prepare("SELECT id FROM users WHERE email = ? AND id <> ?").pluck().get(user.email, user.id);
    if (other) deleteOwned(db, other, CARRIED);
    deleteOwned(db, user.id, CARRIED);
    for (const [table] of CARRIED) insertRows(db, table, tables[table]);
  })();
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
  const tables = rowsOf(db, userId, OWNED);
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
        const body = JSON.stringify({ error: err.expose ? err.message : "Your change could not be saved. Please try again." });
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
  enabled, problem, syncUser, pullUser, pushUser, pullByEmail, claimEmail, removeUser,
  pullPosts, pushPost, pullOutcomes, pushOutcome, deleteOwned, snapshot, restore, OWNED,
};
