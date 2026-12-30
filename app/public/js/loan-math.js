/**
 * The same loan arithmetic as the server (app/lib/loans.js), so sliders answer
 * at once. tests/ui/loan-math.test.js keeps the two in step.
 */
export function monthly(principal, annualPct, months, grace = 0) {
  const r = annualPct / 1200;
  const early = principal * r * grace;
  const owed = principal + early;
  const emi = r ? (owed * r) / (1 - (1 + r) ** -months) : owed / months;
  return { emi, early, owed, interest: emi * months - owed };
}

/** What is owed at the end of every month, from the first loan payment to zero. */
export function balances(principal, annualPct, months, grace = 0) {
  const { emi } = monthly(principal, annualPct, months, grace);
  const r = annualPct / 1200;
  const points = [{ month: 0, owed: principal }];
  for (let m = 1; m <= grace; m += 1) points.push({ month: m, owed: principal * (1 + r * m) });
  let owed = principal * (1 + r * grace);
  for (let m = 1; m <= months; m += 1) {
    owed = Math.max(0, owed * (1 + r) - emi);
    points.push({ month: grace + m, owed });
  }
  return points;
}
