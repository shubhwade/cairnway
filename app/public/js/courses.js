import { $, $$, api, draw, empty, failed, html, lakh, loading, money, number, on } from "./core.js";
import { filterList } from "./filters.js";
import { ranges } from "./plots.js";

const row = (c) => html`<li><div><h3><a href="/course-detail?id=${c.id}">${c.name}</a></h3><p>${c.university_name}, ${[c.city, c.state_province].filter(Boolean).join(", ")}</p>${c.stem_designated ? html`<span class="tag">STEM field</span>` : ""}</div>
  <div class="side-note">${c.median_starting_salary_local ? html`<span>${money(c.median_starting_salary_local, "USD")} <small>median pay after 1 year</small></span>` : html`<small>Pay not published</small>`}<small>${c.coa_total_inr ? `About ${lakh(c.coa_total_inr)} a year` : "Cost not published"}</small></div></li>`;

filterList({
  defaults: { sortBy: "graduates" },
  async load(params) {
    const data = await api(`/api/courses?${params}`);
    return { ...data, count: `${number(data.total)} programme${data.total === 1 ? "" : "s"}`, rows: data.courses.length ? html`${data.courses.map(row)}` : empty("Nothing matches", "Try a broader subject, or remove a filter.") };
  },
});

// ---- Fields compared ----
let fields, all = false;
const BY = { median: (f) => f.median, spread: (f) => f.high - f.low, ratio: (f) => f.median / (f.cost || Infinity), reporting: (f) => f.reporting };
const SAYS = { median: () => "", spread: (f) => `, ${money(f.high - f.low, "USD")} apart`, ratio: (f) => `, ${(f.median / f.cost).toFixed(1)} times a year's cost`, reporting: (f) => `, ${f.reporting} programmes` };
function compare() {
  if (!fields) return;
  const { q, by } = Object.fromEntries(new FormData($("#field-form")));
  const found = fields.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => BY[by](b) - BY[by](a));
  const shown = all ? found : found.slice(0, 25);
  $("#field-count").textContent = `${found.length} fields where at least five programmes report pay. The thick part holds the middle half, the thin line the middle 80%, and the mark is the median.`;
  draw($("#ranges"), found.length
    ? html`${ranges(shown.map((f) => ({ ...f, text: `${money(f.median, "USD")}${SAYS[by](f)}`, href: `/courses?search=${encodeURIComponent(f.name.split(/[ ,]+/).slice(0, 5).join(" "))}` })), { from: 20000, to: 240000 })}<p class="scale-ends"><span>$20,000</span><span>Median pay one year after graduating</span><span>$240,000</span></p>${found.length > shown.length ? html`<button class="btn line small" type="button" data-all>Show all ${found.length}</button>` : ""}`
    : empty("No field matches", "Try one word, such as engineering."));
}
on("click", "[data-view]", async (el) => {
  const open = el.dataset.view === "fields";
  for (const b of $$("[data-view]")) b.setAttribute("aria-selected", b === el);
  $("#fields").hidden = !open;
  $("#programmes").hidden = open;
  if (!open || fields) return;
  loading($("#ranges"), 6);
  try {
    ({ fields } = await api("/api/courses/fields"));
    compare();
  } catch (err) {
    failed($("#ranges"), err);
  }
});
on("click", "[data-all]", () => {
  all = true;
  compare();
});
$("#field-form").addEventListener("input", compare);
$("#field-form").addEventListener("submit", (e) => e.preventDefault());
