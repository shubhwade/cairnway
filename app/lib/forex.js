/**
 * Exchange rates to the rupee, from the European Central Bank's daily
 * reference rates (Frankfurter). The committed rate is used until a fresh one
 * arrives, so a slow or missing service never blocks a page.
 */
const { getDB } = require("../database/db");

const URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR,GBP,CAD,EUR,AUD,SGD,SEK,JPY,NZD";
const AED_PER_USD = 3.6725; // fixed peg; the ECB does not publish the dirham
const RETRY_MS = 6 * 60 * 60 * 1000;

let lastTry = 0;

function toRupees({ rates }) {
  if (!(rates?.INR > 0)) throw new Error("No rupee rate in the reply");
  const out = { USD: rates.INR, AED: rates.INR / AED_PER_USD };
  for (const [code, perUsd] of Object.entries(rates)) {
    if (code !== "INR" && perUsd > 0) out[code] = rates.INR / perUsd;
  }
  return out;
}

function applyRates(rates, date) {
  const db = getDB();
  db.transaction(() => {
    const update = db.prepare("UPDATE countries SET exchange_rate_to_inr = ?, exchange_rate_updated_at = ? WHERE currency = ?");
    for (const [code, rate] of Object.entries(rates)) update.run(rate, date, code);
    db.prepare("UPDATE courses SET coa_total_inr = ROUND(coa_total_local * ?) WHERE coa_total_local IS NOT NULL").run(rates.USD);
  })();
}

async function refreshRates({ force = false } = {}) {
  if (!force && (process.env.CAIRNWAY_OFFLINE || Date.now() - lastTry < RETRY_MS)) return null;
  lastTry = Date.now();
  const response = await fetch(URL, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`Exchange rate service: HTTP ${response.status}`);
  const body = await response.json();
  applyRates(toRupees(body), body.date);
  return body.date;
}

/** Express middleware: try for a fresh rate at most every six hours, never fail the request. */
function freshRates(req, res, next) {
  refreshRates()
    .catch((err) => console.warn("Using saved exchange rates:", err.message))
    .then(() => next());
}

module.exports = { refreshRates, freshRates, toRupees, applyRates };
