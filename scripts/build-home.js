/**
 * Makes app/public/js/home-data.js: the catalogue's own figures behind the
 * homepage, so the page opens without waiting for the server.
 *
 *   node scripts/build-home.js
 *
 * tests/data/scripts.test.js fails when the file no longer matches the catalogue.
 */
const fs = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "app", "public", "js", "home-data.js");
const RANGE = { from: 20000, to: 180000, step: 2000 };
// Drawn from back to front, highest pay first.
const HILLS = { "11.07": "Computer science", "14.10": "Electrical engineering", "52.13": "Management science", "14.19": "Mechanical engineering", "52.02": "Business administration", "51.22": "Public health", "26.01": "Biology" };
const PLOTS = { "11.01": "Computer and information sciences", "52.02": "Business administration", "14.19": "Mechanical engineering", "51.22": "Public health" };
const COURSES = [["Carnegie Mellon University", "11.01"], ["Boston University", "11.07"], ["The University of Texas at Dallas", "11.01"], ["George Mason University", "11.01"]];

const DRAFT = ["Asha Example", "asha@example.com", "Education", "B.Tech in Computer Science, Example Institute of Technology", "Experience", "Intern at a software company. Responsible for reports.", "Worked on the college fest website.", "Projects", "Library app. Helped with testing.", "Skills", "Python, SQL"];
const FIXED = ["Asha Example", "asha@example.com, github.com/asha-example", "Education", "B.Tech in Computer Science, Example Institute of Technology, CGPA 8.6/10", "Experience", "Automated weekly reports in Python, which saved 6 hours a week.", "Built the college fest website, used by 1,200 students.", "Projects", "Designed a library app that reduced queues by 30%. Led 3 students in testing.", "Skills", "Python, SQL, React, Docker, Git"];

/** A smoothed count of programmes at each level of pay, from 0 to 100. */
function outline(pays, width = 7000) {
  const points = [];
  for (let x = RANGE.from; x <= RANGE.to; x += RANGE.step) points.push(pays.reduce((sum, p) => sum + Math.exp(-0.5 * ((p - x) / width) ** 2), 0) / pays.length);
  const top = Math.max(...points);
  return points.map((v) => Math.round((v / top) * 100));
}

function build(db) {
  const { reviewResume } = require("../app/lib/resumeReview");
  const pay = db.prepare("SELECT median_starting_salary_local FROM courses WHERE cip_code = ? AND median_starting_salary_local IS NOT NULL ORDER BY 1").pluck();
  const hills = Object.entries(HILLS).map(([code, name]) => {
    const pays = pay.all(code);
    return { name, median: pays[Math.round((pays.length - 1) / 2)], pays: pays.map((p) => Math.round(p / 100)), outline: outline(pays) };
  }).sort((a, b) => b.median - a.median);
  const points = db.prepare(`SELECT u.name, c.coa_total_local AS cost, c.median_starting_salary_local AS pay FROM courses c JOIN universities u ON u.id = c.university_id
    WHERE c.cip_code = ? AND c.coa_total_local IS NOT NULL AND c.median_starting_salary_local IS NOT NULL ORDER BY u.name`);
  const plots = Object.entries(PLOTS).map(([code, name]) => ({ name, points: points.all(code).map((p) => [p.name, p.cost, p.pay]) }));
  const course = db.prepare("SELECT u.name AS university, u.undergrad_admission_rate AS rate, c.coa_total_inr AS cost FROM courses c JOIN universities u ON u.id = c.university_id WHERE u.name = ? AND c.cip_code = ?");
  const courses = COURSES.map(([name, code]) => {
    const row = course.get(name, code);
    if (!row) throw new Error(`Not in the catalogue: ${name} ${code}`);
    return row;
  });
  const countries = db.prepare("SELECT * FROM countries ORDER BY name").all().map((c) => {
    const rules = JSON.parse(c.rules);
    const figure = (value, rule) => ({ value, status: rule.status });
    return { name: c.name, stay: figure(c.post_study_work_months, rules.post_study_months), hours: figure(c.work_hrs_week_during_study, rules.work_hours), living: figure(Math.round((c.living_cost_year_local * c.exchange_rate_to_inr) / 1000) * 1000, rules.living_year) };
  });
  const score = (lines) => {
    const r = reviewResume(lines.join(" "));
    return { lines, score: r.overallScore, notes: r.weaknesses.map((w) => w.point) };
  };
  return { range: RANGE, hills, plots, courses, countries, resume: [score(DRAFT), score(FIXED)] };
}

const text = (data) => `// Made by scripts/build-home.js from the catalogue. Do not edit by hand.\n${Object.entries(data).map(([key, value]) => `export const ${key} = ${JSON.stringify(value)};\n`).join("")}`;

if (require.main === module) {
  process.env.DB_PATH = ":memory:";
  fs.writeFileSync(FILE, text(build(require("../app/database/db").getDB())));
  console.log(`Wrote ${path.relative(process.cwd(), FILE)}`);
}

module.exports = { build, text, FILE };
