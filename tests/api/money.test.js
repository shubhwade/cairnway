const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, signUp } = require("../helper");

test("loans and budgets", async (t) => {
  const base = await startApp();
  const asha = await signUp(base);
  const ravi = await signUp(base, "ravi@example.com");

  await t.test("the calculator matches the documented example", async () => {
    const { result } = (await asha.get("/api/finance/calculator?principal=4000000&rate=10.5&tenureMonths=120&moratoriumMonths=30")).data;
    assert.equal(Math.round(result.emiAmount), 68142);
  });

  await t.test("a payment covers interest first, then the balance", async () => {
    const { id } = (await asha.post("/api/loans", { lender_name: "Example Bank", principal_inr: 1200000, interest_rate: 12, tenure_months: 60 })).data;
    const { loan } = (await asha.post(`/api/loans/${id}/payment`, { amount: 20000, principal_part: 999999 })).data;
    assert.equal(loan.interest_paid_so_far, 12000);
    assert.equal(loan.remaining_principal, 1192000);
    assert.equal((await asha.get(`/api/loans/${id}/schedule`)).data.schedule.length, 60);
    assert.equal((await ravi.post(`/api/loans/${id}/payment`, { amount: 1 })).status, 404);
    assert.equal((await ravi.del(`/api/loans/${id}`)).status, 404);
    assert.equal((await asha.del(`/api/loans/${id}`)).status, 200);
  });

  await t.test("a month's budget is totalled by the server and can be replaced", async () => {
    const month = { month: 9, year: 2027, country_code: "uk", rent: 700, groceries: 200, part_time_income: 500, total_income: 99999 };
    assert.equal((await asha.post("/api/budget", month)).data.log.net_savings, -400);
    await asha.post("/api/budget", { ...month, rent: 600 });
    const { logs } = (await asha.get("/api/budget")).data;
    assert.deepEqual([logs.length, logs[0].total_expense, logs[0].currency], [1, 800, "GBP"]);
    assert.ok((await asha.get("/api/budget/insights")).data.insights.length >= 2);
    assert.equal((await asha.post("/api/budget", { month: 13, year: 2027 })).status, 400);
  });

  await t.test("the living plan uses the country's funds figure and names its source", async () => {
    const { plan } = (await asha.post("/api/finance/budget-plan", { countryCode: "germany", courseMonths: 24, partTimeIncome: 0 })).data;
    assert.equal(Math.round(plan.total_local), 23808);
    assert.equal(plan.basis.status, "official");
  });
});
