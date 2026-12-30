const express = require("express");
const { getDB } = require("../database/db");
const { loadReferenceData } = require("../database/reference");
const { refreshRates } = require("../lib/forex");
const { asyncHandler } = require("../lib/errors");

const router = express.Router(); // mounted behind requireAdmin

router.post("/sync/reference", (req, res) => {
  const db = getDB();
  db.prepare("DELETE FROM app_meta WHERE key = 'reference'").run();
  loadReferenceData(db);
  return res.json({ ok: true, courses: db.prepare("SELECT COUNT(*) FROM courses").pluck().get() });
});

router.post("/sync/forex", asyncHandler(async (req, res) => {
  const date = await refreshRates({ force: true });
  return res.json({ ok: true, date });
}));

router.get("/stats", (req, res) => {
  const db = getDB();
  const count = (table) => db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get();
  return res.json({
    ok: true,
    counts: {
      Universities: count("universities"),
      Courses: count("courses"),
      Scholarships: count("scholarships"),
      "Accounts on this server": count("users"),
      "Predictions on this server": count("admit_predictions"),
    },
  });
});

module.exports = router;
