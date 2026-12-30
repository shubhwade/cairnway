/** Loan arithmetic. Pure functions; docs/METHODOLOGY.md has a worked example. */

/** The equal monthly instalment that clears a principal over a number of months. */
function monthlyPayment(principal, annualRatePercent, months) {
  if (!(months > 0) || !(principal > 0)) return 0;
  const r = annualRatePercent / 1200;
  if (r === 0) return principal / months;
  const growth = (1 + r) ** months;
  return (principal * r * growth) / (growth - 1);
}

/** Simple interest during the study and grace period, then equal instalments. */
function loanCost({ principal, rate, repaymentMonths = 120, moratoriumMonths = 0 }) {
  const moratoriumInterest = (principal * rate * moratoriumMonths) / 1200;
  const balance = principal + moratoriumInterest;
  const emi = monthlyPayment(balance, rate, repaymentMonths);
  const totalOutflow = emi * repaymentMonths;
  return {
    principal,
    rate,
    repaymentMonths,
    moratoriumMonths,
    emiAmount: emi,
    moratoriumInterestCost: moratoriumInterest,
    principalAtRepaymentStart: balance,
    totalInterestPaid: totalOutflow - principal,
    totalOutflow,
    // A common comfort line: instalments of at most a quarter of gross pay.
    salaryForQuarter: emi * 12 * 4,
  };
}

function schedule(principal, rate, months) {
  const emi = monthlyPayment(principal, rate, months);
  const rows = [];
  let balance = principal;
  for (let month = 1; month <= months && emi > 0; month += 1) {
    const interest = (balance * rate) / 1200;
    const principalPart = Math.min(balance, emi - interest);
    balance = Math.max(0, balance - principalPart);
    rows.push({ month, emi, principalPart, interestPart: interest, remaining: balance });
  }
  return rows;
}

/**
 * Orders lenders for one student: only those whose limits can cover the
 * amount, cheapest indicative starting rate first.
 */
function rankLenders(lenders, { amountLakhs = 0, country = "", hasCollateral = false }) {
  return lenders
    .filter((l) => !country || String(l.countries_supported).split(",").includes(country))
    .map((l) => ({ ...l, limit: hasCollateral ? l.max_loan_lakhs_secured : l.max_loan_lakhs_unsecured }))
    .filter((l) => l.limit >= amountLakhs)
    .sort((a, b) => a.rate_min - b.rate_min || b.limit - a.limit)
    .map((l) => ({
      ...l,
      reason: `Lends up to ₹${l.limit} lakh ${hasCollateral ? "with" : "without"} collateral, from about ${l.rate_min}%.`,
    }));
}

module.exports = { monthlyPayment, loanCost, schedule, rankLenders };
