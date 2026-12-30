/**
 * The admission estimate. Pure functions, no database and no AI, so the same
 * profile always gives the same number. docs/METHODOLOGY.md explains each step.
 *
 * It is a planning aid: a transparent set of rules, not a model trained on
 * admission decisions.
 */
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const number = (value) => Number(value) || 0;

const RULES = {
  noRatePrior: 0.45,
  gpaMiddle: 3.2,
  greMiddle: 315,
  gmatMiddle: 600,
  minIelts: 6.5,
  minToefl: 80,
  minDuolingo: 110,
  floor: 0.05,
  ceiling: 0.9,
  minOutcomes: 5,
  selectiveRate: 0.25,
};

function categorize(probability) {
  if (probability > 0.7) return "Safety";
  if (probability >= 0.4) return "Moderate";
  if (probability >= 0.2) return "Reach";
  return "Dream";
}

function gpaOnFour(profile) {
  const gpa = number(profile.bachelors_gpa);
  const scale = number(profile.bachelors_gpa_scale) || 10;
  return gpa > 0 ? clamp((gpa / scale) * 4, 0, 4) : null;
}

function testStep(profile, add) {
  const gre = number(profile.gre_total);
  const gmat = number(profile.gmat_total);
  if (gre) add("GRE", clamp((gre - RULES.greMiddle) / 100, -0.1, 0.1), `GRE ${gre}, compared with a planning baseline of ${RULES.greMiddle}.`);
  else if (gmat) add("GMAT", clamp((gmat - RULES.gmatMiddle) / 500, -0.1, 0.1), `GMAT ${gmat}, compared with a planning baseline of ${RULES.gmatMiddle}.`);
  else add("GRE or GMAT", 0, "No score yet. Check whether this programme asks for one.", true);
}

function englishStep(profile, add) {
  const tests = [
    ["IELTS", number(profile.ielts_overall), RULES.minIelts],
    ["TOEFL", number(profile.toefl_total), RULES.minToefl],
    ["Duolingo", number(profile.duolingo_score), RULES.minDuolingo],
  ].filter(([, score]) => score > 0);
  if (!tests.length) return add("English test", 0, "No score yet. Most programmes ask for IELTS, TOEFL or Duolingo.", true);
  const [name, score, minimum] = tests.find(([, s, min]) => s >= min) || tests[0];
  if (score >= minimum) return add("English test", 0.02, `${name} ${score} clears a common minimum of ${minimum}.`);
  return add("English test", -0.07, `${name} ${score} is below a common minimum of ${minimum}.`);
}

/** Blend in reported outcomes, at most half the weight, once there are enough. */
function blendOutcomes(estimate, outcomes) {
  const total = outcomes.length;
  if (total < RULES.minOutcomes) return { probability: estimate, weight: 0 };
  const admitted = outcomes.filter((o) => String(o.result).toLowerCase() === "admit").length;
  const weight = Math.min(0.5, total / (total + 20));
  return { probability: estimate * (1 - weight) + (admitted / total) * weight, weight };
}

const SELECTIVE = "Very selective university";

/** Very selective universities refuse many strong applicants, so a good profile only lifts the estimate so far. */
const ceilingFor = (rate) => (rate < RULES.selectiveRate ? 0.15 + 2 * rate : 1);

function estimateAdmission(profile, course, { resumeScore = null, outcomes = [] } = {}) {
  const steps = [];
  const missing = [];
  const add = (factor, change, detail, isMissing = false) => {
    steps.push({ factor, change: Math.round(change * 1000) / 1000, detail });
    if (isMissing) missing.push(factor);
  };

  const rate = course.undergrad_admission_rate;
  const hasRate = rate !== null && rate !== undefined;
  const start = hasRate ? 0.2 + 0.5 * clamp(Number(rate), 0, 1) : RULES.noRatePrior;

  const gpa = gpaOnFour(profile);
  if (gpa === null) add("Grades", -0.05, "No GPA in your profile.", true);
  else add("Grades", clamp((gpa - RULES.gpaMiddle) * 0.2, -0.15, 0.15), `Your GPA is about ${gpa.toFixed(2)} on a 4-point scale, compared with a planning baseline of ${RULES.gpaMiddle}.`);

  testStep(profile, add);
  englishStep(profile, add);

  const months = number(profile.total_work_exp_months);
  if (months >= 6) add("Work experience", clamp(months / 600, 0.01, 0.06), `${months} months of work experience.`);
  const papers = number(profile.research_papers);
  if (papers) add("Research", clamp(papers * 0.03, 0, 0.08), `${papers} research paper${papers === 1 ? "" : "s"}.`);
  const projects = number(profile.projects_count);
  if (projects) add("Projects", clamp(projects * 0.01, 0, 0.04), `${projects} project${projects === 1 ? "" : "s"}.`);
  if (resumeScore) add("Resume review", clamp((number(resumeScore) - 65) / 500, -0.04, 0.05), `Your resume review scored ${Math.round(resumeScore)} out of 100.`);

  const sum = () => start + steps.reduce((total, s) => total + s.change, 0);
  const ceiling = hasRate ? ceilingFor(Number(rate)) : 1;
  if (sum() > ceiling) add(SELECTIVE, ceiling - sum(), `It refuses most applicants, strong ones included, so the estimate stops at ${Math.round(ceiling * 100)}% whatever the profile.`);
  const raw = clamp(sum(), RULES.floor, RULES.ceiling);
  const { probability, weight } = blendOutcomes(raw, outcomes);

  return {
    probability: Math.round(probability * 1000) / 1000,
    category: categorize(probability),
    confidence: outcomes.length >= 20 && missing.length === 0 ? "medium" : "low",
    start: {
      value: Math.round(start * 1000) / 1000,
      detail: hasRate
        ? `The university admits ${Math.round(rate * 100)}% of undergraduate applicants. No graduate rate is published nationally, so this only sets the starting point.`
        : "No admission rate is published for this university, so the estimate starts from the middle.",
    },
    steps,
    missing,
    strengths: steps.filter((s) => s.change > 0.005).sort((a, b) => b.change - a.change),
    gaps: steps.filter((s) => s.factor !== SELECTIVE && (s.change < -0.005 || missing.includes(s.factor))).sort((a, b) => a.change - b.change),
    outcomes: { count: outcomes.length, weight: Math.round(weight * 100) / 100 },
  };
}

/** Compares what a student has said they can fund with an assumed two-year cost. */
function fundingCheck(profile, costPerYearInr, years = 2) {
  if (!costPerYearInr) return null;
  const total = Math.round(costPerYearInr * years);
  const savings = number(profile.savings_lakhs) * 100000;
  const loanLimit = number(profile.max_loan_lakhs) * 100000;
  const loanNeeded = Math.max(0, total - savings);
  const covered = Math.round(clamp((savings + loanLimit) / total, 0, 1) * 100);
  const verdict = covered >= 100 ? "Covered by your plan" : covered >= 70 ? "Close, with a gap to fill" : "Large gap to fill";
  return { years, total, savings, loanLimit, loanNeeded, covered, verdict };
}

module.exports = { estimateAdmission, fundingCheck, categorize, gpaOnFour, blendOutcomes, RULES };
