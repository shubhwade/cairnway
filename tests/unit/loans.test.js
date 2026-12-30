const test = require("node:test");
const assert = require("node:assert/strict");
const { monthlyPayment, loanCost, schedule, rankLenders } = require("../../app/lib/loans");

test("₹40 lakh at 10.5% over 10 years after 30 months gives the figure on the homepage", () => {
  const cost = loanCost({ principal: 4000000, rate: 10.5, repaymentMonths: 120, moratoriumMonths: 30 });
  assert.equal(Math.round(cost.moratoriumInterestCost), 1050000);
  assert.equal(Math.round(cost.emiAmount), 68142);
});

test("total interest includes the interest from the study period", () => {
  const cost = loanCost({ principal: 1000000, rate: 12, repaymentMonths: 60, moratoriumMonths: 24 });
  assert.ok(Math.abs(cost.totalOutflow - 1000000 - cost.totalInterestPaid) < 0.01);
  assert.ok(cost.totalInterestPaid > cost.moratoriumInterestCost);
});

test("a zero rate and a zero amount are safe", () => {
  assert.equal(monthlyPayment(120000, 0, 12), 10000);
  assert.equal(monthlyPayment(0, 10, 12), 0);
  assert.deepEqual(schedule(0, 10, 12), []);
});

test("the schedule repays exactly the amount borrowed", () => {
  const rows = schedule(500000, 9, 36);
  assert.equal(rows.length, 36);
  assert.ok(Math.abs(rows.reduce((sum, r) => sum + r.principalPart, 0) - 500000) < 0.01);
  assert.ok(rows.at(-1).remaining < 0.01);
});

test("lenders are filtered by the limit that applies, then ordered by rate", () => {
  const lenders = [
    { name: "A", rate_min: 11, max_loan_lakhs_secured: 100, max_loan_lakhs_unsecured: 50, countries_supported: "usa,uk" },
    { name: "B", rate_min: 9, max_loan_lakhs_secured: 100, max_loan_lakhs_unsecured: 20, countries_supported: "usa" },
  ];
  assert.deepEqual(rankLenders(lenders, { amountLakhs: 40 }).map((l) => l.name), ["A"]);
  assert.deepEqual(rankLenders(lenders, { amountLakhs: 40, hasCollateral: true }).map((l) => l.name), ["B", "A"]);
  assert.deepEqual(rankLenders(lenders, { country: "uk" }).map((l) => l.name), ["A"]);
});
