const test = require("node:test");
const assert = require("node:assert/strict");
const { matchScholarships } = require("../../app/lib/scholarshipMatcher");
const { reviewPortfolio } = require("../../app/lib/portfolioReview");
const { totals, insights } = require("../../app/lib/budget");

const uk = { name: "UK only", target_countries: "uk", target_degrees: "MS", provider_country: "UK", provider_type: "government" };
const open = { name: "Open", target_countries: "", target_degrees: "", provider_country: "India", provider_type: "private" };

test("a scholarship for another country is left out", () => {
  const names = matchScholarships({ target_countries: "usa", target_degree: "MS" }, [uk, open]).map((s) => s.name);
  assert.deepEqual(names, ["Open"]);
});

test("the best match comes first and says why", () => {
  const [first] = matchScholarships({ target_countries: "uk, usa", target_degree: "MS" }, [open, uk]);
  assert.equal(first.name, "UK only");
  assert.ok(first.reasons.length >= 2);
});

test("an unknown rule is shown as something to check", () => {
  const [match] = matchScholarships({}, [open]);
  assert.ok(match.reasons.includes("Check which countries it covers"));
});

test("the portfolio review names what is missing", () => {
  const review = reviewPortfolio("Hello, I like computers.");
  assert.ok(review.improvementTips.some((t) => t.action === "Link your code"));
  assert.equal(review.designScore, null);
});

test("budget totals ignore negative and unreadable amounts", () => {
  const t = totals({ part_time_income: "800", rent: 500, groceries: -40, transport: "abc" });
  assert.deepEqual([t.total_income, t.total_expense, t.net_savings], [800, 500, 300]);
});

test("budget notes compare months only in the same currency", () => {
  const month = (currency, rent) => ({ currency, ...totals({ rent, dining_out: 100 }) });
  assert.ok(insights([month("USD", 900), month("USD", 400)]).some((n) => /higher/.test(n)));
  assert.ok(!insights([month("USD", 900), month("GBP", 400)]).some((n) => /higher/.test(n)));
});
