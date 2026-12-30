const express = require("express");
const { getDB } = require("../database/db");
const { requireAuth } = require("../lib/middleware");
const { paging, likePattern, boundedNumber } = require("../lib/security");
const { asyncHandler } = require("../lib/errors");
const store = require("../lib/store");

const router = express.Router();

const SORTS = {
  graduates: "c.graduates_count DESC, c.id",
  cost: "c.coa_total_local ASC NULLS LAST, c.id",
  salary: "c.median_starting_salary_local DESC NULLS LAST, c.id",
};
const MIN_PEERS = 5; // fewer than this says little about a field
const FROM = `FROM courses c JOIN universities u ON u.id = c.university_id JOIN countries co ON co.id = u.country_id`;

function filters(query) {
  const where = [];
  const values = [];
  const push = (sql, ...bound) => {
    where.push(sql);
    values.push(...bound);
  };
  // Every word must match the course or the university, so "computer carnegie" works.
  for (const word of String(query.search || "").trim().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 6)) {
    push("(c.name LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\')", likePattern(word), likePattern(word));
  }
  if (query.country) push("co.code = ?", String(query.country).toLowerCase());
  if (query.degree) push("c.degree = ?", String(query.degree));
  if (["1", "true"].includes(query.stemOnly)) push("c.stem_designated = 1");
  if (query.tuitionMaxINR) push("c.coa_total_inr <= ?", boundedNumber(query.tuitionMaxINR, 1e9, 0, 1e9));
  return { where: where.length ? `WHERE ${where.join(" AND ")}` : "", values };
}

router.get("/", (req, res) => {
  const db = getDB();
  const { page, limit, offset } = paging(req.query);
  const { where, values } = filters(req.query);
  const order = Object.hasOwn(SORTS, req.query.sortBy) ? SORTS[req.query.sortBy] : SORTS.graduates;
  const total = db.prepare(`SELECT COUNT(*) ${FROM} ${where}`).pluck().get(...values);
  const courses = db
    .prepare(
      `SELECT c.id, c.name, c.degree, c.cip_code, c.graduates_count, c.stem_designated, c.coa_total_local, c.coa_total_inr,
              c.median_starting_salary_local, c.median_salary_4yr_local,
              u.name AS university_name, u.slug AS university_slug, u.city, u.state_province,
              co.code AS country_code, co.currency
       ${FROM} ${where} ORDER BY ${order} LIMIT ? OFFSET ?`,
    )
    .all(...values, limit, offset);
  return res.json({ ok: true, courses, total, page, pages: Math.ceil(total / limit) || 1 });
});

const at = (sorted, share) => (sorted.length ? sorted[Math.round((sorted.length - 1) * share)] : null);

/** Pay and cost for each field of study, from the programmes that report them. */
router.get("/fields", (req, res) => {
  const fields = new Map();
  for (const c of getDB().prepare("SELECT cip_code, name, graduates_count, coa_total_local AS cost, median_starting_salary_local AS pay FROM courses").all()) {
    if (!fields.has(c.cip_code)) fields.set(c.cip_code, { code: c.cip_code, name: c.name, programmes: 0, graduates: 0, pay: [], cost: [] });
    const f = fields.get(c.cip_code);
    f.programmes += 1;
    f.graduates += c.graduates_count || 0;
    if (c.pay) f.pay.push(c.pay);
    if (c.cost) f.cost.push(c.cost);
  }
  const rows = [...fields.values()].filter((f) => f.pay.length >= MIN_PEERS).map(({ pay, cost, ...f }) => {
    pay.sort((a, b) => a - b);
    cost.sort((a, b) => a - b);
    return { ...f, reporting: pay.length, low: at(pay, 0.1), q1: at(pay, 0.25), median: at(pay, 0.5), q3: at(pay, 0.75), high: at(pay, 0.9), cost: at(cost, 0.5) };
  });
  return res.json({ ok: true, fields: rows.sort((a, b) => b.median - a.median) });
});

const findCourse = (id) => getDB().prepare("SELECT id FROM courses WHERE id = ?").get(Number(id));

router.get("/:id", (req, res) => {
  const db = getDB();
  const course = db
    .prepare(
      `SELECT c.*, u.name AS university_name, u.slug AS university_slug, u.city, u.state_province, u.website,
              u.undergrad_admission_rate, co.code AS country_code, co.name AS country_name, co.currency, co.exchange_rate_to_inr
       ${FROM} WHERE c.id = ?`,
    )
    .get(Number(req.params.id));
  if (!course) return res.status(404).json({ error: "We could not find that course" });
  const saved = Boolean(req.user && db.prepare("SELECT 1 FROM saved_courses WHERE user_id = ? AND course_id = ?").get(req.user.id, course.id));
  return res.json({ ok: true, course, saved });
});

/** The same field at every other university, for pay against cost. */
router.get("/:id/peers", (req, res) => {
  const db = getDB();
  const course = db.prepare("SELECT cip_code, name FROM courses WHERE id = ?").get(Number(req.params.id));
  if (!course) return res.status(404).json({ error: "We could not find that course" });
  const peers = db
    .prepare(
      `SELECT c.id, u.name AS university, u.undergrad_admission_rate AS rate, c.coa_total_local AS cost,
              c.median_starting_salary_local AS pay1, c.median_salary_4yr_local AS pay4
       ${FROM} WHERE c.cip_code = ? AND (c.median_starting_salary_local IS NOT NULL OR c.median_salary_4yr_local IS NOT NULL OR c.id = ?)`,
    )
    .all(course.cip_code, Number(req.params.id));
  return res.json({ ok: true, field: course.name, peers });
});

router.get("/:id/crowdsourced", asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!findCourse(id)) return res.status(404).json({ error: "Not found" });
  await store.pullOutcomes(id);
  const dataPoints = getDB()
    .prepare(
      `SELECT gpa_forty, gre_total, ielts_score, work_exp_years, result, semester_applied, verified, submitted_at
       FROM crowdsourced_data_points WHERE course_id = ? ORDER BY submitted_at DESC LIMIT 200`,
    )
    .all(id);
  return res.json({ ok: true, dataPoints });
}));

router.post("/:id/crowdsource", requireAuth, asyncHandler(async (req, res) => {
  const db = getDB();
  const course = findCourse(req.params.id);
  if (!course) return res.status(404).json({ error: "Not found" });
  const body = req.body || {};
  const result = String(body.result || "").toLowerCase();
  if (!["admit", "reject", "waitlist"].includes(result)) return res.status(400).json({ error: "Choose admit, reject or waitlist" });
  await store.pullOutcomes(course.id);
  // One report per person and course, and it always starts unverified.
  const row = db.transaction(() => {
    const old = db.prepare("SELECT id FROM crowdsourced_data_points WHERE course_id = ? AND submitted_by_user_id = ?").pluck().get(course.id, req.user.id);
    if (old) db.prepare("DELETE FROM crowdsourced_data_points WHERE id = ?").run(old);
    const info = db
      .prepare(
        `INSERT INTO crowdsourced_data_points
           (id, course_id, submitted_by_user_id, gpa_forty, gre_total, ielts_score, work_exp_years, result, semester_applied, verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        old ?? null, course.id, req.user.id,
        boundedNumber(body.gpa_forty, null, 0, 4), boundedNumber(body.gre_total, null, 260, 340),
        boundedNumber(body.ielts_score, null, 0, 9), boundedNumber(body.work_exp_years, null, 0, 50),
        result, String(body.semester_applied || "").slice(0, 40),
      );
    return db.prepare("SELECT * FROM crowdsourced_data_points WHERE id = ?").get(info.lastInsertRowid);
  })();
  await store.pushOutcome(row);
  return res.json({ ok: true });
}));

router.post("/:id/save", requireAuth, (req, res) => {
  const db = getDB();
  const course = findCourse(req.params.id);
  if (!course) return res.status(404).json({ error: "Not found" });
  const removed = db.prepare("DELETE FROM saved_courses WHERE user_id = ? AND course_id = ?").run(req.user.id, course.id).changes;
  if (!removed) db.prepare("INSERT INTO saved_courses (user_id, course_id) VALUES (?, ?)").run(req.user.id, course.id);
  return res.json({ ok: true, saved: !removed });
});

module.exports = router;
