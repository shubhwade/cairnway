const express = require("express");
const { getDB } = require("../database/db");
const { scoreProfile, WEIGHTS } = require("../lib/profileScore");

const router = express.Router();

const NUMBERS = {
  gre_total: [260, 340], gre_verbal: [130, 170], gre_quant: [130, 170],
  gmat_total: [200, 805], gmat_verbal: [6, 90], gmat_quant: [6, 90],
  ielts_overall: [0, 9], toefl_total: [0, 120], duolingo_score: [10, 160],
  bachelors_gpa: [0, 100], bachelors_gpa_scale: [4, 100], bachelors_graduation_year: [1990, 2040],
  tenth_percent: [0, 100], twelfth_percent: [0, 100],
  projects_count: [0, 100], research_papers: [0, 50], open_source_contribs: [0, 1000],
  total_work_exp_months: [0, 600], target_year: [2024, 2040],
  cibil_score: [300, 900], family_income_lpa: [0, 5000], savings_lakhs: [0, 5000],
  property_value_lakhs: [0, 10000], existing_emis_monthly: [0, 1000000],
  max_loan_lakhs: [0, 500], budget_total_lakhs: [0, 5000],
};
const TEXTS = new Set([
  "bachelors_university", "bachelors_university_tier", "bachelors_field", "tenth_board", "twelfth_board", "twelfth_stream",
  "current_employer", "current_role", "awards_and_honors", "github_url", "target_degree", "target_fields", "target_countries",
]);
const LABELS = {
  bachelors_university: "University", bachelors_field: "Field of study", bachelors_gpa: "GPA",
  bachelors_graduation_year: "Graduation year", tenth_percent: "10th marks", twelfth_percent: "12th marks", twelfth_stream: "12th stream",
  english: "An English test", aptitude: "GRE or GMAT",
  total_work_exp_months: "Work experience", projects_count: "Projects",
  target_degree: "Target degree", target_countries: "Target countries", target_year: "Target year",
  family_income_lpa: "Family income", savings_lakhs: "Savings", max_loan_lakhs: "Largest loan you would take",
};

const getProfile = (id) => {
  const db = getDB();
  db.prepare("INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)").run(id);
  return db.prepare("SELECT * FROM student_profiles WHERE user_id = ?").get(id);
};

function saveScores(userId) {
  const scores = scoreProfile(getProfile(userId));
  getDB()
    .prepare(
      `UPDATE student_profiles SET overall_profile_score = @overall, academic_score = @academics, test_score = @tests,
         work_exp_score = @work, research_score = @research, extracurric_score = @extracurric,
         financial_health_score = @finance, last_analyzed_at = @now, updated_at = @now WHERE user_id = @userId`,
    )
    .run({ ...scores, now: new Date().toISOString(), userId });
  return scores;
}

function readField(name, value) {
  const empty = value === null || value === undefined || value === "";
  if (NUMBERS[name]) {
    if (empty) return { value: null };
    const [min, max] = NUMBERS[name];
    const n = Number(value);
    if (!Number.isFinite(n) || n < min || n > max) {
      return { error: `${name.replace(/_/g, " ")} must be between ${min} and ${max}` };
    }
    return { value: n };
  }
  return { value: empty ? null : String(value).trim().slice(0, 1000) };
}

router.get("/", (req, res) => res.json({ ok: true, profile: getProfile(req.user.id), weights: WEIGHTS }));

router.put("/", (req, res) => {
  const current = getProfile(req.user.id);
  const next = {};
  for (const [name, raw] of Object.entries(req.body || {})) {
    if (!NUMBERS[name] && !TEXTS.has(name)) continue;
    const field = readField(name, raw);
    if (field.error) return res.status(400).json({ error: field.error });
    next[name] = field.value;
  }
  const gpa = next.bachelors_gpa ?? current.bachelors_gpa;
  const scale = next.bachelors_gpa_scale ?? current.bachelors_gpa_scale ?? 10;
  if (gpa > scale) return res.status(400).json({ error: `A GPA of ${gpa} is higher than its scale of ${scale}. Change the scale to match your marksheet.` });

  const names = Object.keys(next);
  if (names.length) {
    getDB().prepare(`UPDATE student_profiles SET ${names.map((n) => `${n} = @${n}`).join(", ")} WHERE user_id = @user_id`).run({ ...next, user_id: req.user.id });
  }
  const scores = saveScores(req.user.id);
  return res.json({ ok: true, profile: getProfile(req.user.id), scores });
});

router.get("/completeness", (req, res) => {
  const p = getProfile(req.user.id);
  const has = {
    ...p,
    english: p.ielts_overall || p.toefl_total || p.duolingo_score,
    aptitude: p.gre_total || p.gmat_total,
  };
  // Zero is an answer (no projects, no savings); only a blank is missing.
  const missing = Object.keys(LABELS).filter((k) => has[k] === null || has[k] === undefined || has[k] === "");
  const total = Object.keys(LABELS).length;
  return res.json({ ok: true, percent: Math.round(((total - missing.length) / total) * 100), missing: missing.map((k) => LABELS[k]) });
});

router.post("/recompute-scores", (req, res) => res.json({ ok: true, scores: saveScores(req.user.id) }));

module.exports = router;
