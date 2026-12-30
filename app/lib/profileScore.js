/** The profile score shown on the dashboard. A fixed formula: docs/METHODOLOGY.md lists the weights. */
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const number = (value) => Number(value) || 0;

const WEIGHTS = { academics: 0.24, tests: 0.18, work: 0.14, research: 0.16, extracurric: 0.1, finance: 0.18 };

function scoreProfile(profile) {
  const p = profile || {};
  const share = (value, low, high) => clamp(((number(value) - low) / (high - low)) * 100, 0, 100);
  const percent = (value) => {
    const n = number(value);
    return n > 0 && n <= 10 ? n * 10 : clamp(n, 0, 100); // boards report either a percentage or a 10-point CGPA
  };

  const marks = [
    [(number(p.bachelors_gpa) / (number(p.bachelors_gpa_scale) || 10)) * 100, 0.7],
    [percent(p.tenth_percent), 0.15],
    [percent(p.twelfth_percent), 0.15],
  ].filter(([value]) => value > 0);
  // Average only the marks that were given, so a missing board result is not a zero.
  const weight = marks.reduce((sum, [, w]) => sum + w, 0);
  const academics = weight ? marks.reduce((sum, [value, w]) => sum + value * w, 0) / weight : 0;

  const aptitude = Math.max(p.gre_total ? share(p.gre_total, 260, 340) : 0, p.gmat_total ? share(p.gmat_total, 200, 800) : 0);
  const english = Math.max(
    p.ielts_overall ? share(p.ielts_overall, 0, 9) : 0,
    p.toefl_total ? share(p.toefl_total, 0, 120) : 0,
    p.duolingo_score ? share(p.duolingo_score, 10, 160) : 0,
  );
  const tests = aptitude && english ? aptitude * 0.7 + english * 0.3 : aptitude || english;

  const parts = {
    academics,
    tests,
    work: Math.min(100, number(p.total_work_exp_months) * 2.5),
    research: Math.min(100, number(p.research_papers) * 35 + number(p.projects_count) * 5),
    extracurric: Math.min(100, number(p.projects_count) * 12 + number(p.open_source_contribs) * 4 + (p.awards_and_honors ? 20 : 0)),
    finance: Math.min(
      100,
      number(p.savings_lakhs) * 2 + number(p.family_income_lpa) * 2 + (number(p.property_value_lakhs) > 0 ? 20 : 0) + (number(p.cibil_score) >= 720 ? 20 : 0),
    ),
  };
  const overall = Object.entries(WEIGHTS).reduce((sum, [key, w]) => sum + parts[key] * w, 0);
  return Object.fromEntries(Object.entries({ overall, ...parts }).map(([k, v]) => [k, Math.round(clamp(v, 0, 100))]));
}

module.exports = { scoreProfile, WEIGHTS };
