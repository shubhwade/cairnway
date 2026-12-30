const test = require("node:test");
const assert = require("node:assert/strict");
const { scoreProfile, WEIGHTS } = require("../../app/lib/profileScore");

test("the weights add up to one", () => {
  assert.ok(Math.abs(Object.values(WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

test("an empty profile scores zero, not a flattering default", () => {
  assert.deepEqual(Object.values(scoreProfile({})), [0, 0, 0, 0, 0, 0, 0]);
});

test("a missing board mark is left out of the average", () => {
  assert.equal(scoreProfile({ bachelors_gpa: 8, bachelors_gpa_scale: 10 }).academics, 80);
});

test("board marks work as a percentage or a 10-point grade", () => {
  assert.equal(scoreProfile({ tenth_percent: 9.2 }).academics, 92);
  assert.equal(scoreProfile({ tenth_percent: 92 }).academics, 92);
});

test("every score stays within 0 and 100", () => {
  const extreme = scoreProfile({ bachelors_gpa: 10, bachelors_gpa_scale: 10, gre_total: 340, ielts_overall: 9, total_work_exp_months: 600, research_papers: 50, projects_count: 100, savings_lakhs: 5000 });
  for (const value of Object.values(extreme)) assert.ok(value >= 0 && value <= 100);
});
