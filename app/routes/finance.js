const express = require("express");
const { getDB } = require("../database/db");
const { requireAuth } = require("../lib/middleware");
const { boundedNumber } = require("../lib/security");
const { loanCost, rankLenders } = require("../lib/loans");

const router = express.Router();
const allLenders = () => getDB().prepare("SELECT * FROM lenders ORDER BY rate_min").all();

router.get("/lenders", (req, res) => {
  const amountLakhs = boundedNumber(req.query.loanAmountLakhs, 0, 0, 10000);
  const hasCollateral = ["1", "true"].includes(req.query.hasCollateral);
  const country = String(req.query.country || "").toLowerCase();
  const lenders = amountLakhs || country || hasCollateral ? rankLenders(allLenders(), { amountLakhs, country, hasCollateral }) : allLenders();
  return res.json({ ok: true, lenders });
});

router.get("/lenders/rank", requireAuth, (req, res) => {
  const profile = getDB().prepare("SELECT property_value_lakhs, max_loan_lakhs FROM student_profiles WHERE user_id = ?").get(req.user.id);
  const ranked = rankLenders(allLenders(), {
    amountLakhs: boundedNumber(req.query.loanAmountLakhs, profile?.max_loan_lakhs || 0, 0, 10000),
    country: String(req.query.country || "").toLowerCase(),
    hasCollateral: Number(profile?.property_value_lakhs || 0) > 0,
  });
  return res.json({ ok: true, ranked });
});

router.get("/lenders/:id", (req, res) => {
  const lender = getDB().prepare("SELECT * FROM lenders WHERE id = ?").get(Number(req.params.id));
  if (!lender) return res.status(404).json({ error: "Not found" });
  return res.json({ ok: true, lender });
});

const loanInput = (source, principalKey) => ({
  principal: boundedNumber(source[principalKey], 0, 0, 1e9),
  rate: boundedNumber(source.rate, 0, 0, 50),
  repaymentMonths: Math.round(boundedNumber(source.tenureMonths, 120, 1, 480)),
  moratoriumMonths: Math.round(boundedNumber(source.moratoriumMonths, 30, 0, 120)),
});

router.post("/lenders/compare", (req, res) => {
  const ids = (Array.isArray(req.body?.lenderIds) ? req.body.lenderIds : []).map(Number).slice(0, 3);
  const lenders = allLenders().filter((l) => ids.includes(l.id));
  if (!lenders.length) return res.status(400).json({ error: "Choose at least one lender" });
  const input = loanInput(req.body, "loanAmount");
  return res.json({ ok: true, comparisons: lenders.map((lender) => ({ lender, cost: loanCost({ ...input, rate: lender.rate_min }) })) });
});

router.get("/calculator", (req, res) => res.json({ ok: true, result: loanCost(loanInput(req.query, "principal")) }));

router.post("/budget-plan", (req, res) => {
  const country = getDB().prepare("SELECT * FROM countries WHERE code = ?").get(String(req.body?.countryCode || "").toLowerCase());
  if (!country) return res.status(404).json({ error: "Choose a country" });
  const months = Math.round(boundedNumber(req.body.courseMonths, 12, 1, 72));
  const income = boundedNumber(req.body.partTimeIncome, 0, 0, 1e7);
  const expense = country.living_cost_year_local / 12;
  const totalLocal = (expense - income) * months;
  return res.json({
    ok: true,
    plan: {
      country: country.code, currency: country.currency, months, income,
      expense, net: income - expense, total_local: totalLocal,
      total_inr: Math.round(totalLocal * country.exchange_rate_to_inr),
      basis: JSON.parse(country.rules).living_year,
    },
  });
});

module.exports = router;
