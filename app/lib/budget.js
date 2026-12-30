/** Monthly budget arithmetic. Pure functions. */
const INCOME = ["part_time_income", "ta_ra_stipend", "freelance_income", "other_income"];
const EXPENSES = [
  "rent", "groceries", "dining_out", "transport", "utilities", "phone_internet", "health_insurance", "medical_expenses",
  "entertainment", "clothing", "books", "travel_within_country", "travel_to_india", "remittance_to_india", "university_fees", "miscellaneous",
];
const FIXED = new Set(["rent", "utilities", "phone_internet", "health_insurance", "university_fees"]);
const amount = (value) => Math.min(1e9, Math.max(0, Number(value) || 0));
const label = (key) => key.replace(/_/g, " ");

function totals(entry) {
  const amounts = Object.fromEntries([...INCOME, ...EXPENSES].map((k) => [k, amount(entry[k])]));
  const total_income = INCOME.reduce((sum, k) => sum + amounts[k], 0);
  const total_expense = EXPENSES.reduce((sum, k) => sum + amounts[k], 0);
  return { ...amounts, total_income, total_expense, net_savings: total_income - total_expense };
}

/** Plain observations from the latest months, newest first. */
function insights(months) {
  const [latest, previous] = months;
  const notes = [];
  if (latest.net_savings < 0) notes.push(`You spent ${Math.round(-latest.net_savings)} ${latest.currency} more than came in.`);
  else notes.push(`You kept ${Math.round(latest.net_savings)} ${latest.currency} this month.`);
  const flexible = EXPENSES.filter((k) => !FIXED.has(k)).sort((a, b) => latest[b] - latest[a])[0];
  if (latest[flexible] > 0) {
    notes.push(`Your largest flexible cost is ${label(flexible)}. Cutting it by a tenth saves ${Math.round(latest[flexible] / 10)} ${latest.currency}.`);
  }
  if (previous && previous.currency === latest.currency && previous.total_expense > 0) {
    const change = Math.round(((latest.total_expense - previous.total_expense) / previous.total_expense) * 100);
    if (Math.abs(change) >= 5) notes.push(`Spending is ${Math.abs(change)}% ${change > 0 ? "higher" : "lower"} than in your previous entry.`);
  }
  return notes;
}

module.exports = { totals, insights, INCOME, EXPENSES };
