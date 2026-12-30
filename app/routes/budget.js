const express = require("express");
const { getDB } = require("../database/db");
const { totals, insights } = require("../lib/budget");

const router = express.Router();

router.get("/", (req, res) => {
  const year = Number(req.query.year);
  const logs = getDB()
    .prepare(`SELECT * FROM budget_logs WHERE user_id = ? ${year ? "AND year = ?" : ""} ORDER BY year DESC, month DESC LIMIT 36`)
    .all(...(year ? [req.user.id, year] : [req.user.id]));
  return res.json({ ok: true, logs });
});

router.post("/", (req, res) => {
  const db = getDB();
  const body = req.body || {};
  const month = Number(body.month);
  const year = Number(body.year);
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 2000 || year > 2100) {
    return res.status(400).json({ error: "Choose a month and year" });
  }
  const country = db.prepare("SELECT code, currency, exchange_rate_to_inr FROM countries WHERE code = ?").get(String(body.country_code || ""));
  const row = {
    user_id: req.user.id,
    month,
    year,
    country_code: country?.code || "",
    city_name: String(body.city_name || "").slice(0, 100),
    currency: country?.currency || String(body.currency || "INR").slice(0, 3).toUpperCase(),
    exchange_rate_used: country?.exchange_rate_to_inr || 1,
    notes: String(body.notes || "").slice(0, 500),
    ...totals(body),
  };
  const columns = Object.keys(row);
  db.prepare(
    `INSERT INTO budget_logs (${columns.join(",")}) VALUES (${columns.map((c) => `@${c}`).join(",")})
     ON CONFLICT(user_id, month, year) DO UPDATE SET
       ${columns.slice(3).map((c) => `${c} = excluded.${c}`).join(", ")}, updated_at = datetime('now')`,
  ).run(row);
  return res.json({ ok: true, log: row });
});

router.get("/insights", (req, res) => {
  const months = getDB().prepare("SELECT * FROM budget_logs WHERE user_id = ? ORDER BY year DESC, month DESC LIMIT 3").all(req.user.id);
  return res.json({ ok: true, insights: months.length ? insights(months) : [] });
});

router.delete("/:year/:month", (req, res) => {
  const { changes } = getDB().prepare("DELETE FROM budget_logs WHERE user_id = ? AND year = ? AND month = ?").run(req.user.id, Number(req.params.year), Number(req.params.month));
  return changes ? res.json({ ok: true }) : res.status(404).json({ error: "Not found" });
});

module.exports = router;
