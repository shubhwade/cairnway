const test = require("node:test");
const assert = require("node:assert/strict");
const { loanCost } = require("../../app/lib/loans");

const load = () => import("../../app/public/js/odds.js");
const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test("the odds of each number of offers add up", async () => {
  const { offers, oneOffer } = await load();
  const odds = offers([0.5, 0.2]);
  [0.4, 0.5, 0.1].forEach((p, i) => near(odds[i], p));
  near(offers([0.1, 0.4, 0.75, 0.9]).reduce((a, b) => a + b), 1);
  const { low, high } = oneOffer([0.5, 0.2]);
  near(low, 0.5);
  near(high, 0.6);
  assert.deepEqual(oneOffer([]), { low: 0, high: 0 });
});

test("a debt clears in the month the balance reaches zero, or never", async () => {
  const { monthsToClear, payback } = await load();
  assert.equal(monthsToClear(0, 10, 100), 0);
  assert.equal(monthsToClear(1200, 0, 100), 12);
  assert.equal(monthsToClear(100000, 12, 1000), null);
  let left = 5e6, n = 0;
  while (left > 0) {
    left = left * (1 + 10.5 / 1200) - 90000;
    n += 1;
  }
  assert.equal(monthsToClear(5e6, 10.5, 90000), n);
  assert.equal(payback({ costYear: 1e6, savings: 3e6, rate: 10, pay: 5e6, share: 0.3 }).months, 0);
  const plan = payback({ costYear: 2.5e6, savings: 1e6, rate: 10.5, pay: 5e6, share: 0.3 });
  assert.equal(plan.borrow, 4e6);
  near(plan.owed, 5.05e6, 1);
});

test("paying extra saves the interest a month-by-month count says it does", async () => {
  const { overpay } = await load();
  const base = loanCost({ principal: 4e6, rate: 10.5, repaymentMonths: 120, moratoriumMonths: 30 });
  const same = overpay(4e6, 10.5, 120, 30, 0);
  assert.equal(same.months, 120);
  near(same.saved, 0, 5);
  let left = 5.05e6, interest = 0, n = 0;
  while (left > 0.01) {
    const add = left * (10.5 / 1200);
    interest += add;
    left -= Math.min(left + add, base.emiAmount + 5000) - add;
    n += 1;
  }
  const more = overpay(4e6, 10.5, 120, 30, 5000);
  assert.equal(more.months, n);
  near(more.saved, base.emiAmount * 120 - 5.05e6 - interest, 50);
});

test("loan changes are listed largest first, each on its own", async () => {
  const { sensitivity } = await load();
  const rows = sensitivity(4e6, 10.5, 120, 30);
  assert.equal(rows.length, 4);
  const size = (r) => Math.max(r.more, -r.less);
  rows.forEach((r, i) => assert.ok(r.less < 0 && r.more > 0 && (!i || size(rows[i - 1]) >= size(r))));
});

test("countries rank by the weights given, and a gap scores nothing", async () => {
  const { weigh } = await load();
  const rows = [{ n: "a", cost: 1, stay: null }, { n: "b", cost: 3, stay: 36 }, { n: "c", cost: 2, stay: 12 }];
  const measures = [{ key: "cost", value: (r) => r.cost, less: true }, { key: "stay", value: (r) => r.stay }];
  const order = (w) => weigh(rows, measures, w).map((r) => r.row.n).join("");
  assert.equal(order({ cost: 10, stay: 0 }), "acb");
  assert.equal(order({ cost: 0, stay: 10 }), "bac");
  assert.equal(weigh(rows, measures, { cost: 0, stay: 0 })[0].score, 0);
  near(weigh(rows, measures, { cost: 5, stay: 5 }).find((r) => r.row.n === "a").score, 0.5);
});

test("the biggest lever is found with the real estimate", async () => {
  const { pull } = await load();
  const { estimateAdmission } = require("../../app/lib/admitEstimate");
  const course = { undergrad_admission_rate: 0.6 };
  const list = pull({ bachelors_gpa: 8, bachelors_gpa_scale: 10, gre_total: 310, ielts_overall: 7 }, (p) => [estimateAdmission(p, course).probability]);
  assert.equal(list[0].name, "GRE 10 points higher");
  near(list[0].gain, 0.1, 0.001);
  assert.ok(!list.some((l) => l.name.startsWith("English")));
});
