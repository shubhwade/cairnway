const test = require("node:test");
const assert = require("node:assert/strict");
const { loanCost } = require("../../app/lib/loans");

test("the sliders and the server agree on every loan", async () => {
  const { monthly } = await import("../../app/public/js/loan-math.js");
  for (const principal of [100000, 4000000, 15000000]) {
    for (const rate of [0, 6, 10.5, 18]) {
      for (const [months, grace] of [[12, 0], [120, 30], [240, 48]]) {
        const page = monthly(principal, rate, months, grace);
        const server = loanCost({ principal, rate, repaymentMonths: months, moratoriumMonths: grace });
        assert.ok(Math.abs(page.emi - server.emiAmount) < 0.01, `${principal} ${rate} ${months} ${grace}`);
        assert.ok(Math.abs(page.early + page.interest - server.totalInterestPaid) < 0.01);
      }
    }
  }
});

test("the balance line rises while studying and ends at zero", async () => {
  const { balances } = await import("../../app/public/js/loan-math.js");
  const line = balances(4000000, 10.5, 120, 30);
  assert.equal(line.length, 151);
  assert.equal(line[0].owed, 4000000);
  assert.equal(Math.round(line[30].owed), 5050000);
  assert.ok(line.at(-1).owed < 1);
});
