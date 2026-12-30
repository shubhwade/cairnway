const test = require("node:test");
const assert = require("node:assert/strict");
const { estimateAdmission, fundingCheck, categorize, gpaOnFour, blendOutcomes } = require("../../app/lib/admitEstimate");

const strong = { bachelors_gpa: 9.2, bachelors_gpa_scale: 10, gre_total: 330, ielts_overall: 8, total_work_exp_months: 24, research_papers: 1, projects_count: 4 };
const weak = { bachelors_gpa: 6, bachelors_gpa_scale: 10, gre_total: 295, ielts_overall: 6 };

test("the worked example in the methodology gives the documented number", () => {
  const profile = { bachelors_gpa: 8.6, bachelors_gpa_scale: 10, gre_total: 322, ielts_overall: 7.5, total_work_exp_months: 24, projects_count: 3 };
  const result = estimateAdmission(profile, { undergrad_admission_rate: 0.5 });
  // 0.45 start + 0.048 grades + 0.07 GRE + 0.02 IELTS + 0.04 work + 0.03 projects
  assert.equal(result.start.value, 0.45);
  assert.equal(result.probability, 0.658);
  assert.equal(result.category, "Moderate");
});

test("a stronger profile and a less selective school both raise the estimate", () => {
  const course = { undergrad_admission_rate: 0.3 };
  assert.ok(estimateAdmission(strong, course).probability > estimateAdmission(weak, course).probability);
  assert.ok(estimateAdmission(weak, { undergrad_admission_rate: 0.9 }).probability > estimateAdmission(weak, course).probability);
});

test("the estimate stays between 5% and 90%", () => {
  assert.ok(estimateAdmission(strong, { undergrad_admission_rate: 1 }).probability <= 0.9);
  assert.ok(estimateAdmission({ bachelors_gpa: 1, gre_total: 260, ielts_overall: 1 }, { undergrad_admission_rate: 0 }).probability >= 0.05);
});

test("missing answers are listed and never treated as scores", () => {
  const result = estimateAdmission({}, { undergrad_admission_rate: null });
  assert.deepEqual(result.missing, ["Grades", "GRE or GMAT", "English test"]);
  assert.equal(result.confidence, "low");
  assert.match(result.start.detail, /No admission rate is published/);
});

test("a 4-point GPA and a 10-point GPA are put on the same scale", () => {
  assert.equal(gpaOnFour({ bachelors_gpa: 3.6, bachelors_gpa_scale: 4 }), 3.6);
  assert.equal(gpaOnFour({ bachelors_gpa: 9, bachelors_gpa_scale: 10 }), 3.6);
  assert.equal(gpaOnFour({}), null);
});

test("reported outcomes count only from five up, and for at most half", () => {
  const admits = (n) => Array.from({ length: n }, () => ({ result: "admit" }));
  assert.deepEqual(blendOutcomes(0.4, admits(4)), { probability: 0.4, weight: 0 });
  assert.equal(blendOutcomes(0.4, admits(20)).weight, 0.5);
  assert.equal(blendOutcomes(0.4, admits(200)).weight, 0.5);
});

test("categories change at 20, 40 and 70 percent", () => {
  assert.deepEqual([0.19, 0.2, 0.4, 0.7, 0.71].map(categorize), ["Dream", "Reach", "Moderate", "Moderate", "Safety"]);
});

test("the funding check adds savings and the loan limit", () => {
  const plan = fundingCheck({ savings_lakhs: 20, max_loan_lakhs: 40 }, 4000000);
  assert.deepEqual([plan.total, plan.loanNeeded, plan.covered], [8000000, 6000000, 75]);
  assert.equal(fundingCheck({}, null), null);
});

test("a strong profile cannot turn a very selective university into a safe choice", () => {
  const result = estimateAdmission(strong, { undergrad_admission_rate: 0.12 });
  assert.equal(result.probability, 0.39);
  assert.equal(result.category, "Reach");
  assert.equal(result.steps.at(-1).factor, "Very selective university");
  assert.ok(!result.gaps.some((g) => g.factor === "Very selective university"));
  const total = result.start.value + result.steps.reduce((sum, s) => sum + s.change, 0);
  assert.ok(Math.abs(total - result.probability) < 0.002, "the steps add up to the estimate");
});
