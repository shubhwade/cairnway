const express = require("express");
const { getDB } = require("../database/db");
const { requireAuth } = require("../lib/middleware");
const { paging, likePattern } = require("../lib/security");
const { matchScholarships } = require("../lib/scholarshipMatcher");

const router = express.Router();

function withSaved(rows, user) {
  const saved = new Set(user ? getDB().prepare("SELECT scholarship_id FROM scholarship_saves WHERE user_id = ?").pluck().all(user.id) : []);
  return rows.map((r) => ({ ...r, saved: saved.has(r.id) }));
}

router.get("/", (req, res) => {
  const db = getDB();
  const { page, limit, offset } = paging(req.query);
  const where = ["is_active = 1"];
  const values = [];
  if (req.query.country) {
    where.push("(',' || target_countries || ',') LIKE ?");
    values.push(`%,${String(req.query.country).toLowerCase().replace(/[^a-z]/g, "")},%`);
  }
  if (req.query.degree) {
    // A listing that names no degree may still be open to this one.
    where.push("(target_degrees = '' OR (',' || target_degrees || ',') LIKE ?)");
    values.push(`%,${String(req.query.degree).replace(/[^A-Za-z]/g, "")},%`);
  }
  if (req.query.search) {
    where.push("(name LIKE ? ESCAPE '\\' OR provider LIKE ? ESCAPE '\\')");
    values.push(likePattern(req.query.search), likePattern(req.query.search));
  }
  if (req.query.saved === "1" && req.user) {
    where.push("id IN (SELECT scholarship_id FROM scholarship_saves WHERE user_id = ?)");
    values.push(req.user.id);
  }
  const sql = `FROM scholarships WHERE ${where.join(" AND ")}`;
  const total = db.prepare(`SELECT COUNT(*) ${sql}`).pluck().get(...values);
  const rows = db
    .prepare(`SELECT id, name, provider, provider_type, provider_country, target_countries, target_degrees, open_to, application_url ${sql} ORDER BY name LIMIT ? OFFSET ?`)
    .all(...values, limit, offset);
  return res.json({ ok: true, scholarships: withSaved(rows, req.user), total, page, pages: Math.ceil(total / limit) || 1 });
});

router.get("/matched", requireAuth, (req, res) => {
  const db = getDB();
  const profile = db.prepare("SELECT * FROM student_profiles WHERE user_id = ?").get(req.user.id);
  const rows = db
    .prepare("SELECT id, name, provider, provider_type, provider_country, target_countries, target_degrees, open_to, application_url FROM scholarships WHERE is_active = 1")
    .all();
  return res.json({ ok: true, matched: withSaved(matchScholarships(profile, rows), req.user) });
});

router.get("/:id", (req, res) => {
  const row = getDB().prepare("SELECT * FROM scholarships WHERE id = ?").get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: "Not found" });
  return res.json({ ok: true, scholarship: row });
});

router.post("/:id/save", requireAuth, (req, res) => {
  const db = getDB();
  const id = db.prepare("SELECT id FROM scholarships WHERE id = ? AND is_active = 1").pluck().get(Number(req.params.id));
  if (!id) return res.status(404).json({ error: "Not found" });
  const removed = db.prepare("DELETE FROM scholarship_saves WHERE user_id = ? AND scholarship_id = ?").run(req.user.id, id).changes;
  if (!removed) db.prepare("INSERT INTO scholarship_saves (user_id, scholarship_id) VALUES (?, ?)").run(req.user.id, id);
  return res.json({ ok: true, saved: !removed });
});

module.exports = router;
