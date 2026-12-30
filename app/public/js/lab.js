/** A list of estimates that answers as the scores move. Runs the server's own estimate code. */
import { $, $$, draw, html, lakh, percent } from "./core.js";
import { estimateAdmission } from "./admit-math.js";
import { offers, oneOffer, pull } from "./odds.js";

const chance = (profile, resumeScore, c) => estimateAdmission(profile, { undergrad_admission_rate: c.rate }, { resumeScore, outcomes: c.outcomes }).probability;
export const chances = ({ profile, resumeScore, courses }, changes = {}) => courses.map((c) => chance({ ...profile, ...changes }, resumeScore, c));
export const levers = (basis) => pull(basis.profile, (p) => chances({ ...basis, profile: p }));
export const between = ({ low, high }) => (percent(low) === percent(high) ? percent(low) : `${percent(low)} to ${percent(high)}`);
export const points = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n * 100).toFixed(1).replace(/\.0$/, "")}`;

const SLIDERS = [
  { name: "bachelors_gpa", label: "GPA", min: (s) => s * 0.4, max: (s) => s, step: (s) => (s > 10 ? 1 : s > 4 ? 0.1 : 0.05), start: (p, s) => p.bachelors_gpa || s * 0.8 },
  { name: "gre_total", label: "GRE", min: () => 290, max: () => 340, step: () => 1, start: (p) => p.gre_total || 315 },
  { name: "ielts_overall", label: "IELTS", min: () => 5, max: () => 9, step: () => 0.5, start: (p) => p.ielts_overall || 6.5 },
  { name: "total_work_exp_months", label: "Months of work", min: () => 0, max: () => 60, step: () => 1, start: (p) => p.total_work_exp_months || 0 },
  { name: "research_papers", label: "Research papers", min: () => 0, max: () => 4, step: () => 1, start: (p) => p.research_papers || 0 },
];

export function lab(el, basis) {
  const { profile, courses } = basis;
  const scale = profile.bachelors_gpa_scale || 10;
  const now = chances(basis);
  // GMAT, TOEFL and Duolingo give way to the sliders only once those are moved.
  const swap = { gre_total: { gmat_total: null }, ielts_overall: { toefl_total: null, duolingo_score: null } };
  const best = levers(basis);
  draw(el, html`<div class="title"><h2>What if your scores change?</h2><button class="btn line small" type="button" data-reset>Back to my profile</button></div>
    <div class="split even"><form class="sliders">${SLIDERS.map((s) => html`<label class="slide"><span>${s.label} <output></output></span><input name="${s.name}" type="range" min="${s.min(scale)}" max="${s.max(scale)}" step="${s.step(scale)}" value="${s.start(profile, scale)}" /></label>`)}
      <h3 style="margin-top:30px">What would help this list most</h3><p class="quiet">Average change across it, in points.</p><ol class="levers">${best.map((l) => html`<li><span>${l.name}</span><b>${points(l.gain)}</b><i style="--n:${best[0].gain ? Math.max(0, (l.gain / best[0].gain) * 100) : 0}"></i></li>`)}</ol></form>
    <div><p>At least one offer</p><strong class="big-number" data-one></strong><p class="quiet" style="margin:8px 0 20px">The low end is your best single chance. The high end treats every decision as separate, which flatters a list of similar universities.</p>
      <div class="shift">${courses.map((c, i) => html`<div style="--was:${now[i] * 100}"><b>${c.university}</b><span></span><i><u></u></i></div>`)}</div>
      <h3 style="margin-top:28px">How many offers</h3><div class="columns" data-offers role="img"></div></div></div>`);
  const form = $("form", el), moved = new Set();
  const work = () => {
    const changes = {};
    for (const name of moved) Object.assign(changes, { [name]: Number(form.elements[name].value) }, name === "bachelors_gpa" ? { bachelors_gpa_scale: scale } : swap[name]);
    $$(".slide", form).forEach((label) => {
      const input = $("input", label), own = profile[input.name];
      $("output", label).textContent = !moved.has(input.name) && (own === null || own === undefined) ? "Not given" : input.value;
    });
    const list = chances(basis, changes), one = oneOffer(list), odds = offers(list);
    $("[data-one]", el).textContent = between(one);
    $$(".shift > div", el).forEach((row, i) => {
      row.style.setProperty("--n", list[i] * 100);
      const d = Math.round((list[i] - now[i]) * 100);
      $("span", row).textContent = `${percent(list[i])}${d ? ` (${d > 0 ? "+" : "−"}${Math.abs(d)})` : ""}`;
    });
    const top = Math.max(...odds), bars = $("[data-offers]", el);
    if (!bars.children.length) draw(bars, html`${odds.map((_, k) => html`<div><b></b><i></i><span>${k}</span></div>`)}`);
    bars.setAttribute("aria-label", odds.map((p, k) => `${k} offers: ${percent(p)}`).join(", "));
    [...bars.children].forEach((col, k) => {
      $("b", col).textContent = percent(odds[k]);
      col.style.setProperty("--n", (odds[k] / top) * 100);
    });
  };
  form.addEventListener("input", (e) => {
    moved.add(e.target.name);
    work();
  });
  form.addEventListener("submit", (e) => e.preventDefault());
  $("[data-reset]", el).addEventListener("click", () => {
    moved.clear();
    form.reset();
    work();
  });
  work();
}

/** Two years of cost against savings and the largest loan, for the dashboard. */
export function planFacts(el, basis) {
  const { profile, courses } = basis;
  const one = oneOffer(chances(basis)), best = levers(basis)[0];
  const costs = courses.map((c) => c.costYear).filter(Boolean).map((c) => c * 2).sort((a, b) => a - b);
  const funds = ((profile.savings_lakhs || 0) + (profile.max_loan_lakhs || 0)) * 1e5;
  const within = costs.filter((c) => c <= funds).length;
  draw(el, html`<dl class="facts">
    <div><dt>At least one offer</dt><dd>${between(one)}<small>From the ${courses.length} course${courses.length === 1 ? "" : "s"} you estimated last</small></dd></div>
    ${costs.length ? html`<div><dt>Two years would cost</dt><dd>${costs.length > 1 && lakh(costs[0]) !== lakh(costs.at(-1)) ? html`${lakh(costs[0])} to ${lakh(costs.at(-1))}` : lakh(costs[0])}<small>${funds ? `Your savings and largest loan, ${lakh(funds)}, cover ${within} of ${costs.length}` : html`<a href="/profile#money">Add your savings</a> to see what you can cover`}</small></dd></div>` : ""}
    ${best?.gain > 0 ? html`<div><dt>What would help most</dt><dd>${points(best.gain)} ${points(best.gain) === "+1" ? "point" : "points"}<small>${best.name}. <a href="/predict">Try it</a></small></dd></div>` : ""}</dl>`);
}
