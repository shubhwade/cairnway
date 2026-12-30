/**
 * Uses the planning rules without the website.
 *
 *   node examples/estimate.js                         the sample student
 *   node examples/estimate.js my-profile.json "data dallas"
 */
const fs = require("node:fs");
const path = require("node:path");

process.env.DB_PATH ||= ":memory:";
const { getDB } = require("../app/database/db");
const { estimateAdmission, fundingCheck } = require("../app/lib/admitEstimate");
const { loanCost } = require("../app/lib/loans");

const profile = JSON.parse(fs.readFileSync(process.argv[2] || path.join(__dirname, "sample-profile.json"), "utf8"));
const words = (process.argv[3] || "computer science").split(/\s+/);

const courses = getDB()
  .prepare(
    `SELECT c.name, c.coa_total_inr, u.name AS university, u.undergrad_admission_rate
     FROM courses c JOIN universities u ON u.id = c.university_id
     WHERE ${words.map(() => "(c.name || ' ' || u.name) LIKE ?").join(" AND ")}
     ORDER BY c.graduates_count DESC LIMIT 5`,
  )
  .all(...words.map((w) => `%${w}%`));

for (const course of courses) {
  const result = estimateAdmission(profile, course);
  console.log(`${String(Math.round(result.probability * 100)).padStart(3)}%  ${result.category.padEnd(8)}  ${course.name}, ${course.university}`);
}
if (courses.length) {
  const funding = fundingCheck(profile, courses[0].coa_total_inr);
  if (funding) console.log(`\nTwo years at ${courses[0].university}: ₹${(funding.total / 1e5).toFixed(1)} lakh. ${funding.verdict}.`);
}
const loan = loanCost({ principal: profile.max_loan_lakhs * 1e5, rate: 10.5, repaymentMonths: 120, moratoriumMonths: 30 });
console.log(`A ₹${profile.max_loan_lakhs} lakh loan at 10.5%: ₹${Math.round(loan.emiAmount).toLocaleString("en-IN")} a month for 10 years.`);
