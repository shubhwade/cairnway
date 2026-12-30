/** The arithmetic behind the analysis panels. No page access, so tests can load it in Node. */
import { monthly } from "./loan-math.js";

/** How likely each number of offers is, if every decision were independent. */
export function offers(chances) {
  let odds = [1];
  for (const p of chances) odds = Array.from({ length: odds.length + 1 }, (_, k) => (odds[k] || 0) * (1 - p) + (k ? odds[k - 1] * p : 0));
  return odds;
}

/**
 * The chance of at least one offer. Universities look for similar things, so
 * decisions move together: the truth lies between the best single chance and
 * the figure for independent decisions.
 */
export const oneOffer = (chances) => (chances.length ? { low: Math.max(...chances), high: 1 - offers(chances)[0] } : { low: 0, high: 0 });

/** The share of values below a number, from 0 to 1. */
export const shareBelow = (values, n) => (values.length ? values.filter((v) => v < n).length / values.length : 0);
export function middle(values) {
  const sorted = values.filter((v) => v !== null && v !== undefined).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const half = (sorted.length - 1) / 2;
  return (sorted[Math.floor(half)] + sorted[Math.ceil(half)]) / 2;
}

/** Realistic steps a student could take, and what each does to the estimate. */
export const LEVERS = [
  { name: "GRE 10 points higher", apply: (p) => (p.gre_total ? { gre_total: Math.min(340, p.gre_total + 10) } : p.gmat_total ? null : { gre_total: 320 }), first: "Take the GRE and score 320" },
  { name: "English score past the usual minimum", apply: (p) => (p.ielts_overall >= 6.5 || p.toefl_total >= 80 || p.duolingo_score >= 110 ? null : { ielts_overall: 7 }) },
  { name: "Six more months of work", apply: (p) => ({ total_work_exp_months: (p.total_work_exp_months || 0) + 6 }) },
  { name: "One research paper more", apply: (p) => ({ research_papers: (p.research_papers || 0) + 1 }) },
  { name: "One project more", apply: (p) => ({ projects_count: (p.projects_count || 0) + 1 }) },
];

/** The average change each lever makes across a list, largest first. `estimate(profile)` returns a list of chances. */
export function pull(profile, estimate) {
  const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
  const now = mean(estimate(profile));
  return LEVERS.map((lever) => {
    const change = lever.apply(profile);
    return change && { name: !profile.gre_total && lever.first ? lever.first : lever.name, gain: mean(estimate({ ...profile, ...change })) - now };
  }).filter(Boolean).sort((a, b) => b.gain - a.gain);
}

/** Months to clear a debt with a fixed payment, or null when interest outruns it. */
export function monthsToClear(owed, annualPct, payment) {
  if (owed <= 0) return 0;
  const r = annualPct / 1200;
  if (payment <= owed * r) return null;
  return Math.ceil(r ? -Math.log(1 - (owed * r) / payment) / Math.log(1 + r) : owed / payment);
}

/** A two-year degree paid with savings first, then a loan, then a share of pay. All in rupees. */
export function payback({ costYear, savings, rate, pay, share, years = 2, wait = 6 }) {
  const cost = costYear * years;
  const borrow = Math.max(0, cost - savings);
  const { owed } = monthly(borrow, rate, 120, years * 12 + wait);
  return { cost, borrow, owed, months: monthsToClear(owed, rate, (pay * share) / 12) };
}

/** What an extra payment each month saves on a loan. */
export function overpay(principal, annualPct, months, grace, extra) {
  const { emi, owed, interest } = monthly(principal, annualPct, months, grace);
  const n = monthsToClear(owed, annualPct, emi + extra) ?? months;
  let left = owed, paid = 0;
  for (let i = 0; i < n; i += 1) {
    const add = (left * annualPct) / 1200;
    paid += add;
    left = Math.max(0, left + add - emi - extra);
  }
  return { months: Math.min(n, months), saved: Math.max(0, interest - paid) };
}

/** How the monthly payment answers to each term of the loan, one change at a time. */
export function sensitivity(principal, annualPct, months, grace) {
  const emi = (p, r, n, g) => monthly(p, r, n, g).emi;
  const now = emi(principal, annualPct, months, grace);
  const row = (name, less, more) => ({ name, less: less - now, more: more - now });
  return [
    row("Borrow ₹5 lakh less or more", emi(Math.max(0, principal - 5e5), annualPct, months, grace), emi(principal + 5e5, annualPct, months, grace)),
    row("Rate 1 point lower or higher", emi(principal, Math.max(0, annualPct - 1), months, grace), emi(principal, annualPct + 1, months, grace)),
    row("Repay over 2 years more or less", emi(principal, annualPct, months + 24, grace), emi(principal, annualPct, Math.max(12, months - 24), grace)),
    row("Start repaying 6 months sooner or later", emi(principal, annualPct, months, Math.max(0, grace - 6)), emi(principal, annualPct, months, grace + 6)),
  ].sort((a, b) => Math.max(b.more, -b.less) - Math.max(a.more, -a.less));
}

/** Ranks rows by weighted scores. Each measure is scaled from 0, the worst listed, to 1, the best. A gap scores 0. */
export function weigh(rows, measures, weights) {
  const total = measures.reduce((sum, m) => sum + (weights[m.key] || 0), 0);
  const ends = measures.map((m) => {
    const values = rows.map(m.value).filter((v) => v !== null && v !== undefined);
    return [Math.min(...values), Math.max(...values)];
  });
  return rows.map((row) => {
    const parts = measures.map((m, i) => {
      const v = m.value(row), [low, high] = ends[i];
      const level = v === null || v === undefined || high === low ? 0 : (v - low) / (high - low);
      return { key: m.key, score: total && v !== null && v !== undefined ? ((m.less ? 1 - level : level) * (weights[m.key] || 0)) / total : 0 };
    });
    return { row, parts, score: parts.reduce((sum, p) => sum + p.score, 0) };
  }).sort((a, b) => b.score - a.score);
}
