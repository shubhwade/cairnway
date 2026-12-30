const crypto = require("crypto");
const express = require("express");
const { getDB } = require("../database/db");
const { requireAuth } = require("../lib/middleware");
const { paging, likePattern } = require("../lib/security");
const { asyncHandler } = require("../lib/errors");

const router = express.Router();

const PROGRAMMES = "(SELECT COUNT(*) FROM courses c WHERE c.university_id = u.id)";
const COST = "(u.undergrad_tuition_local + u.living_cost_local)";
const SORTS = {
  graduates: "u.grad_students DESC NULLS LAST, u.name",
  programmes: `${PROGRAMMES} DESC, u.name`,
  cost: `${COST} ASC NULLS LAST, u.name`,
  admission: "u.undergrad_admission_rate ASC NULLS LAST, u.name",
  name: "u.name",
};

function filters(query) {
  const where = [];
  const values = [];
  const codes = String(query.country || "").toLowerCase().split(",").map((c) => c.trim()).filter(Boolean).slice(0, 13);
  if (codes.length) {
    where.push(`co.code IN (${codes.map(() => "?").join(",")})`);
    values.push(...codes);
  }
  const search = String(query.search || "").trim().slice(0, 100);
  if (search) {
    where.push("(u.name LIKE ? ESCAPE '\\' OR u.city LIKE ? ESCAPE '\\')");
    values.push(likePattern(search), likePattern(search));
  }
  if (query.withData === "1") where.push("u.data_source = 'college_scorecard'");
  return { where: where.length ? `WHERE ${where.join(" AND ")}` : "", values };
}

router.get("/", (req, res) => {
  const db = getDB();
  const { page, limit, offset } = paging(req.query);
  const { where, values } = filters(req.query);
  const from = `FROM universities u JOIN countries co ON co.id = u.country_id ${where}`;
  const order = Object.hasOwn(SORTS, req.query.sortBy) ? SORTS[req.query.sortBy] : SORTS.graduates;
  const total = db.prepare(`SELECT COUNT(*) ${from}`).pluck().get(...values);
  const universities = db
    .prepare(
      `SELECT u.id, u.name, u.slug, u.city, u.state_province, u.website, u.university_type, u.data_source,
              u.grad_students, u.undergrad_admission_rate,
              co.code AS country_code, co.name AS country_name, co.currency,
              ${PROGRAMMES} AS programme_count, ${COST} AS cost_year_local,
              ROUND(${COST} * co.exchange_rate_to_inr) AS cost_year_inr
       ${from} ORDER BY ${order} LIMIT ? OFFSET ?`,
    )
    .all(...values, limit, offset);
  return res.json({ ok: true, universities, total, page, pages: Math.ceil(total / limit) || 1 });
});

/** Every US university that publishes a cost and an admission rate, small enough to plot at once. */
router.get("/map", (req, res) => {
  const points = getDB()
    .prepare(
      `SELECT u.slug, u.name, u.state_province AS state, u.grad_students AS students, u.undergrad_admission_rate AS rate, ${COST} AS cost
       FROM universities u WHERE u.data_source = 'college_scorecard' AND u.undergrad_admission_rate > 0 AND ${COST} IS NOT NULL ORDER BY u.name`,
    )
    .all();
  return res.json({ ok: true, points });
});

router.get("/global-search", asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 100);
  if (q.length < 2) return res.json({ ok: true, universities: [] });
  let data;
  try {
    const response = await fetch(`http://universities.hipolabs.com/search?name=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
  } catch (err) {
    console.warn("Worldwide search failed:", err.message);
    return res.status(502).json({ error: "The worldwide directory did not answer. Search the Cairnway catalogue instead, or try again shortly." });
  }
  const universities = data.slice(0, 30).map((u) => ({
    id: `global_${crypto.createHash("sha256").update(`${u.name}_${u.country}`).digest("hex").slice(0, 10)}`,
    name: String(u.name || ""),
    country_name: String(u.country || ""),
    country_code: String(u.alpha_two_code || ""),
    website: /^https?:\/\//.test(u.web_pages?.[0]) ? u.web_pages[0] : "",
    is_global: true,
  }));
  return res.json({ ok: true, universities });
}));

router.get("/compare", (req, res) => {
  const ids = String(req.query.ids || "").split(",").map(Number).filter(Number.isInteger).slice(0, 5);
  if (!ids.length) return res.status(400).json({ error: "ids required" });
  const universities = getDB()
    .prepare(
      `SELECT u.*, co.code AS country_code FROM universities u
       JOIN countries co ON co.id = u.country_id WHERE u.id IN (${ids.map(() => "?").join(",")})`,
    )
    .all(...ids);
  return res.json({ ok: true, universities });
});

router.get("/:slug", (req, res) => {
  const db = getDB();
  const university = db
    .prepare(
      `SELECT u.*, ${COST} AS cost_year_local, ROUND(${COST} * co.exchange_rate_to_inr) AS cost_year_inr,
              co.code AS country_code, co.name AS country_name, co.currency, co.exchange_rate_to_inr
       FROM universities u JOIN countries co ON co.id = u.country_id WHERE u.slug = ?`,
    )
    .get(req.params.slug);
  if (!university) return res.status(404).json({ error: "We could not find that university" });
  const courses = db
    .prepare(
      `SELECT id, name, degree, cip_code, graduates_count, stem_designated, median_starting_salary_local, median_salary_4yr_local
       FROM courses WHERE university_id = ? ORDER BY graduates_count DESC, name`,
    )
    .all(university.id);
  const saved = Boolean(
    req.user && db.prepare("SELECT 1 FROM saved_universities WHERE user_id = ? AND university_id = ?").get(req.user.id, university.id),
  );
  return res.json({ ok: true, university, courses, saved });
});

router.post("/:slug/save", requireAuth, (req, res) => {
  const db = getDB();
  const id = db.prepare("SELECT id FROM universities WHERE slug = ?").pluck().get(req.params.slug);
  if (!id) return res.status(404).json({ error: "Not found" });
  const removed = db.prepare("DELETE FROM saved_universities WHERE user_id = ? AND university_id = ?").run(req.user.id, id).changes;
  if (!removed) db.prepare("INSERT INTO saved_universities (user_id, university_id) VALUES (?, ?)").run(req.user.id, id);
  return res.json({ ok: true, saved: !removed });
});

module.exports = router;
