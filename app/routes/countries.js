const express = require("express");
const { getDB } = require("../database/db");
const { refreshRates } = require("../lib/forex");
const { asyncHandler } = require("../lib/errors");

const router = express.Router();

const withRules = (row) => ({
  ...row,
  rules: JSON.parse(row.rules),
  living_month_inr: Math.round((row.living_cost_year_local * row.exchange_rate_to_inr) / 12),
});
const find = (code) => getDB().prepare("SELECT * FROM countries WHERE code = ?").get(String(code).toLowerCase());

router.get("/", (req, res) => {
  const countries = getDB().prepare("SELECT * FROM countries ORDER BY name").all().map(withRules);
  return res.json({ ok: true, countries });
});

router.get("/compare", (req, res) => {
  const codes = String(req.query.codes || "").toLowerCase().split(",").map((c) => c.trim()).filter(Boolean).slice(0, 3);
  const countries = codes.map(find).filter(Boolean).map(withRules);
  if (!countries.length) return res.status(400).json({ error: "Choose up to three countries" });
  return res.json({ ok: true, countries });
});

router.post("/refresh-rates", asyncHandler(async (req, res) => {
  const date = await refreshRates().catch((err) => {
    console.warn("Using saved exchange rates:", err.message);
    return null;
  });
  return res.json({ ok: true, updated: Boolean(date) });
}));

router.get("/:code", (req, res) => {
  const row = find(req.params.code);
  if (!row) return res.status(404).json({ error: "We do not cover that country yet" });
  return res.json({ ok: true, country: withRules(row) });
});

router.get("/:code/earning", (req, res) => {
  const row = find(req.params.code);
  if (!row) return res.status(404).json({ error: "We do not cover that country yet" });
  const { rules } = withRules(row);
  return res.json({ ok: true, country: { code: row.code, name: row.name, flag_emoji: row.flag_emoji, currency: row.currency }, work: rules.work_hours, afterStudy: rules.post_study_months, options: EARNING });
});

// General routes, the same in every country. The country's own legal limit is shown beside them.
const EARNING = [
  { title: "Campus jobs", kind: "Part-time", detail: "Library, labs, dining and offices. They usually suit class hours best.", first: "Search your university's student jobs portal in your first week." },
  { title: "Teaching or research assistant", kind: "Academic", detail: "Paid work for a professor or department, sometimes with a fee waiver.", first: "Email professors whose work matches yours, with a short resume, before term starts." },
  { title: "Internships", kind: "Career", detail: "Often part of the course. Some countries need extra permission first.", first: "Ask the international office what your visa needs before you accept." },
  { title: "Off-campus part-time work", kind: "Part-time", detail: "Retail, hospitality and delivery. Rules differ sharply by country and visa.", first: "Check that your visa allows off-campus work, and the weekly limit." },
  { title: "Tutoring", kind: "Skills", detail: "Your own subject or a language. Self-employment is not allowed on many student visas.", first: "Start with your university's paid tutoring centre, which counts as employment." },
];

module.exports = router;
