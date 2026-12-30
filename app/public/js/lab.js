/** A list of estimates that answers as the scores move. Runs the server's own estimate code. */
import { $, $$, draw, html, lakh, percent } from "./core.js";
import { estimateAdmission } from "./admit-math.js";
import { offers, oneOffer, pull } from "./odds.js";
import { chanceAxis } from "./plots.js";

const chance = (profile, resumeScore, c) => estimateAdmission(profile, { undergrad_admission_rate: c.rate }, { resumeScore, outcomes: c.outcomes }).probability;
export const chances = ({ profile, resumeScore, courses }, changes = {}) => courses.map((c) => chance({ ...profile, ...changes }, resumeScore, c));
export const levers = (basis) => pull(basis.profile, (p) => chances({ ...basis, profile: p }));
// No list is certain, so nothing here reads 100%.
const sure = (p) => percent(Math.min(0.99, p));
export const between = ({ low, high }) => (sure(low) === sure(high) ? sure(low) : `${sure(low)} to ${sure(high)}`);
export const points = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n * 100).toFixed(1).replace(/\.0$/, "")}`;

const SLIDERS = [
  { name: "bachelors_gpa", label: "GPA", min: (s) => s * 0.4, max: (s) => s, step: (s) => (s > 10 ? 1 : s > 4 ? 0.1 : 0.05), start: (p, s) => p.bachelors_gpa || s * 0.8 },
  { name: "gre_total", label: "GRE", min: () => 290, max: () => 340, step: () => 1, start: (p) => p.gre_total || 315 },
  { name: "ielts_overall", label: "IELTS", min: () => 5, max: () => 9, step: () => 0.5, start: (p) => p.ielts_overall || 6.5 },
  { name: "total_work_exp_months", label: "Months of work", min: () => 0, max: () => 60, step: () => 1, start: (p) => p.total_work_exp_months || 0 },
  { name: "research_papers", label: "Research papers", min: () => 0, max: () => 4, step: () => 1, start: (p) => p.research_papers || 0 },
];

export function lab(el, given) {
  const { profile } = given;
  const order = new Map(chances(given).map((p, i) => [given.courses[i], p]));
  const courses = [...given.courses].sort((a, b) => order.get(b) - order.get(a)), basis = { ...given, courses };
  const scale = profile.bachelors_gpa_scale || 10;
  const now = chances(basis);
  // GMAT, TOEFL and Duolingo give way to the sliders only once those are moved.
  const swap = { gre_total: { gmat_total: null }, ielts_overall: { toefl_total: null, duolingo_score: null } };
  const best = levers(basis);
  draw(el, html`<div class="title"><h2>What if your scores change?</h2><button class="btn line small" type="button" data-reset disabled>Back to my profile</button></div>
    <div class="lab"><div class="lab-in"><form><p class="lab-label">Your scores</p>${SLIDERS.map((s) => html`<label class="slide"><span>${s.label} <output></output></span><input name="${s.name}" type="range" min="${s.min(scale)}" max="${s.max(scale)}" step="${s.step(scale)}" value="${s.start(profile, scale)}" /></label>`)}</form>
      <div><p class="lab-label">What would help most, in points</p><ol class="levers">${best.map((l) => html`<li><span>${l.name}</span><b>${points(l.gain)}</b><i style="--n:${best[0].gain ? Math.max(0, (l.gain / best[0].gain) * 100) : 0}"></i></li>`)}</ol></div></div>
    <div class="lab-out">
      <div><p class="lab-label">At least one offer</p><strong class="big-number" data-one></strong><p class="quiet">From your best single chance, up to every decision being separate. Similar universities sit nearer the low end.</p></div>
      <div><p class="lab-label">How many offers</p><div class="columns" data-offers role="img"></div></div>
      <div class="wide" data-shift>${chanceAxis(courses.map((c, i) => ({ name: c.university, note: c.name, chance: now[i], was: now[i], under: "no change" })))}</div>
    </div></div>`);
  const form = $("form", el), moved = new Set();
  const work = () => {
    const changes = {};
    for (const name of moved) Object.assign(changes, { [name]: Number(form.elements[name].value) }, name === "bachelors_gpa" ? { bachelors_gpa_scale: scale } : swap[name]);
    $$(".slide", form).forEach((label) => {
      const input = $("input", label), own = profile[input.name];
      input.toggleAttribute("data-moved", moved.has(input.name));
      $("output", label).textContent = !moved.has(input.name) && (own === null || own === undefined) ? "Not given" : input.value;
    });
    $("[data-reset]", el).disabled = !moved.size;
    const list = chances(basis, changes), one = oneOffer(list), odds = offers(list);
    $("[data-one]", el).textContent = between(one);
    $$("[data-shift] li", el).forEach((row, i) => {
      const d = Math.round(list[i] * 100) - Math.round(now[i] * 100);
      row.style.setProperty("--n", (list[i] * 100).toFixed(1));
      row.classList.toggle("moved", d !== 0);
      draw($("b", row), html`${percent(list[i])}<small>${d ? `${d > 0 ? "+" : "−"}${Math.abs(d)} points` : "no change"}</small>`);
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

/** The money a student has said they could put in, in rupees. */
export const fundsOf = (profile) => ((profile.savings_lakhs || 0) + (profile.max_loan_lakhs || 0)) * 1e5;

/** The headline figures of a plan. */
export function planFacts(el, basis, score) {
  const { profile, courses } = basis;
  const best = levers(basis)[0], funds = fundsOf(profile);
  const costs = courses.map((c) => c.costYear).filter(Boolean).map((c) => c * 2).sort((a, b) => a - b);
  const within = costs.filter((c) => c <= funds).length;
  draw(el, html`<dl class="facts">
    <div><dt>At least one offer</dt><dd>${courses.length ? between(oneOffer(chances(basis))) : "None yet"}<small>${courses.length ? `Across the ${courses.length} course${courses.length === 1 ? "" : "s"} you estimated last` : html`<a href="/predict">Estimate a course</a> to start`}</small></dd></div>
    <div><dt>Courses you can fund</dt><dd>${costs.length ? `${within} of ${costs.length}` : "None yet"}<small>${funds ? `With ${lakh(funds)} from savings and your largest loan` : html`<a href="/profile#money">Add your savings</a> to see`}</small></dd></div>
    <div><dt>What would help most</dt><dd>${courses.length && best?.gain > 0 ? `${points(best.gain)} points` : "None yet"}<small>${courses.length && best?.gain > 0 ? html`${best.name}. <a href="/predict">Try it</a>` : "Shows once you have an estimate"}</small></dd></div>
    <div><dt>Profile score</dt><dd>${Math.round(score || 0)}<small>Of 100, from what you have filled in</small></dd></div></dl>`);
}
