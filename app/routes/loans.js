const express = require("express");
const { getDB } = require("../database/db");
const { boundedNumber } = require("../lib/security");
const { monthlyPayment, schedule } = require("../lib/loans");

const router = express.Router();
const find = (req) => getDB().prepare("SELECT * FROM loan_trackers WHERE id = ? AND user_id = ?").get(Number(req.params.id), req.user.id);

router.get("/", (req, res) => {
  const loans = getDB().prepare("SELECT * FROM loan_trackers WHERE user_id = ? ORDER BY created_at DESC, id DESC").all(req.user.id);
  return res.json({ ok: true, loans });
});

router.post("/", (req, res) => {
  const body = req.body || {};
  const principal = boundedNumber(body.principal_inr, 0, 0, 1e9);
  const rate = boundedNumber(body.interest_rate, 0, 0, 50);
  const months = Math.round(boundedNumber(body.tenure_months, 120, 1, 480));
  const lender = String(body.lender_name || "").trim().slice(0, 120);
  if (!lender || !principal) return res.status(400).json({ error: "Enter the lender and the amount" });
  const { lastInsertRowid } = getDB()
    .prepare(
      `INSERT INTO loan_trackers (user_id, lender_name, principal_inr, interest_rate, tenure_months, emi_amount_monthly, remaining_principal, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'repaying')`,
    )
    .run(req.user.id, lender, principal, rate, months, monthlyPayment(principal, rate, months), principal);
  return res.json({ ok: true, id: Number(lastInsertRowid) });
});

/** Splits a payment into interest and principal, so the balance is always worked out here. */
router.post("/:id/payment", (req, res) => {
  const db = getDB();
  const loan = find(req);
  if (!loan) return res.status(404).json({ error: "Not found" });
  const paid = boundedNumber(req.body?.amount, 0, 0, 1e9);
  if (!paid) return res.status(400).json({ error: "Enter the amount you paid" });
  const interest = Math.min(paid, (loan.remaining_principal * loan.interest_rate) / 1200);
  const principal = Math.min(loan.remaining_principal, paid - interest);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.body.paid_date) ? req.body.paid_date : new Date().toISOString().slice(0, 10);
  db.transaction(() => {
    db.prepare("INSERT INTO emi_payments (loan_tracker_id, paid_date, amount, principal_part, interest_part, status) VALUES (?, ?, ?, ?, ?, 'paid')").run(loan.id, date, paid, principal, interest);
    db.prepare(
      `UPDATE loan_trackers SET total_paid_so_far = total_paid_so_far + ?, principal_repaid = principal_repaid + ?,
         interest_paid_so_far = interest_paid_so_far + ?, remaining_principal = remaining_principal - ?,
         status = CASE WHEN remaining_principal - ? < 1 THEN 'closed' ELSE status END,
         last_payment_date = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(paid, principal, interest, principal, principal, date, loan.id);
  })();
  return res.json({ ok: true, loan: find(req) });
});

router.get("/:id/schedule", (req, res) => {
  const loan = find(req);
  if (!loan) return res.status(404).json({ error: "Not found" });
  return res.json({ ok: true, schedule: schedule(loan.principal_inr, loan.interest_rate, loan.tenure_months) });
});

router.delete("/:id", (req, res) => {
  const db = getDB();
  const loan = find(req);
  if (!loan) return res.status(404).json({ error: "Not found" });
  db.transaction(() => {
    db.prepare("DELETE FROM emi_payments WHERE loan_tracker_id = ?").run(loan.id);
    db.prepare("DELETE FROM loan_trackers WHERE id = ?").run(loan.id);
  })();
  return res.json({ ok: true });
});

module.exports = router;
