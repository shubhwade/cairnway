/** Orders scholarships for one student by fixed rules. Pure functions. */
const list = (text) => String(text || "").toLowerCase().split(",").map((t) => t.trim()).filter(Boolean);

function matchOne(profile, scholarship) {
  const countries = list(scholarship.target_countries);
  const degrees = list(scholarship.target_degrees);
  const wantedCountries = list(profile.target_countries);
  const wantedDegree = list(profile.target_degree)[0];
  const reasons = [];
  let score = 0;

  if (wantedCountries.length && countries.length) {
    const shared = wantedCountries.filter((c) => countries.includes(c));
    if (!shared.length) return null;
    score += 40;
    reasons.push("Covers a country on your list");
  }
  if (wantedDegree && degrees.length) {
    if (!degrees.includes(wantedDegree)) return null;
    score += 30;
    reasons.push(`Open to ${profile.target_degree} applicants`);
  }
  if (scholarship.provider_country === "India") {
    score += 10;
    reasons.push("Set up for Indian students");
  }
  if (scholarship.provider_type === "government") {
    score += 5;
    reasons.push("Government funded");
  }
  if (scholarship.open_to) {
    score -= 20;
    reasons.unshift(scholarship.open_to);
  }
  if (!countries.length) reasons.push("Check which countries it covers");
  if (!degrees.length) reasons.push("Check which degrees it covers");
  return { ...scholarship, score, reasons };
}

function matchScholarships(profile, scholarships, limit = 20) {
  return scholarships
    .map((s) => matchOne(profile || {}, s))
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit);
}

module.exports = { matchScholarships };
