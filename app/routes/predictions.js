const express = require("express");
const { getDB } = require("../database/db");
const { runPrediction, basisFor } = require("../lib/predictions");
const { asyncHandler } = require("../lib/errors");
const { notify } = require("../lib/notify");

const router = express.Router();
const CATEGORIES = ["Safety", "Moderate", "Reach", "Dream"];

router.post("/", asyncHandler(async (req, res) => {
  const courseId = Number(req.body?.courseId);
  if (!Number.isInteger(courseId)) return res.status(400).json({ error: "Choose a course first" });
  const prediction = await runPrediction(req.user.id, courseId, { resumeId: Number(req.body.resumeId) || null });
  return res.json({ ok: true, prediction });
}));

router.get("/", (req, res) => {
  const predictions = getDB()
    .prepare(
      `SELECT p.id, p.course_id, p.admit_probability, p.admit_category, p.created_at,
              c.name AS course_name, u.name AS university_name
       FROM admit_predictions p
       JOIN courses c ON c.id = p.course_id
       JOIN universities u ON u.id = p.university_id
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC, p.id DESC LIMIT 200`,
    )
    .all(req.user.id);
  return res.json({ ok: true, predictions });
});

router.get("/basis", asyncHandler(async (req, res) => {
  const ids = [...new Set(String(req.query.courses || "").split(",").map(Number))].filter((n) => Number.isInteger(n) && n > 0).slice(0, 12);
  return res.json({ ok: true, ...(await basisFor(req.user.id, ids)) });
}));

router.get("/:id", (req, res) => {
  const row = getDB().prepare("SELECT * FROM admit_predictions WHERE id = ? AND user_id = ?").get(Number(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: "Not found" });
  return res.json({ ok: true, prediction: row });
});

router.post("/shortlist", asyncHandler(async (req, res) => {
  const ids = [...new Set((Array.isArray(req.body?.courseIds) ? req.body.courseIds : []).map(Number))].filter(Number.isInteger).slice(0, 10);
  if (!ids.length) return res.status(400).json({ error: "Choose at least one course" });
  const results = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  for (const id of ids) {
    // Ten AI calls in a row would time out; the written advice is on each course page.
    const prediction = await runPrediction(req.user.id, id, { withAi: false });
    results[prediction.category].push(prediction);
  }
  const summary = CATEGORIES.filter((c) => results[c].length).map((c) => `${results[c].length} ${c.toLowerCase()}`).join(", ");
  notify(req.user.id, { type: "prediction", title: "Your list has been estimated", body: `${ids.length} courses: ${summary}.`, url: "/predict" });
  return res.json({ ok: true, results });
}));

module.exports = router;
