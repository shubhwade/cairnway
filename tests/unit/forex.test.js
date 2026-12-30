const test = require("node:test");
const assert = require("node:assert/strict");
require("../helper");
const { toRupees, applyRates } = require("../../app/lib/forex");
const { getDB } = require("../../app/database/db");

test("rates are turned into rupees per unit", () => {
  const out = toRupees({ rates: { INR: 90, GBP: 0.75, JPY: 150 } });
  assert.equal(out.USD, 90);
  assert.equal(out.GBP, 120);
  assert.equal(out.JPY, 0.6);
  assert.ok(Math.abs(out.AED - 24.5065) < 0.001);
});

test("a reply without a rupee rate is refused", () => {
  assert.throws(() => toRupees({ rates: { GBP: 0.75 } }), /rupee/);
  assert.throws(() => toRupees({}), /rupee/);
});

test("new rates update countries and course costs together", () => {
  applyRates({ USD: 100 }, "2030-01-01");
  const db = getDB();
  assert.equal(db.prepare("SELECT exchange_rate_to_inr FROM countries WHERE code = 'usa'").pluck().get(), 100);
  const wrong = db.prepare("SELECT COUNT(*) FROM courses WHERE coa_total_local IS NOT NULL AND coa_total_inr <> ROUND(coa_total_local * 100)").pluck().get();
  assert.equal(wrong, 0);
});
