import { $, $$, addToShortlist, api, countries, draw, empty, failed, html, lakh, money, number, on, percent, webLink } from "./core.js";
import { filterList } from "./filters.js";
import { middle } from "./odds.js";
import { scatter } from "./plots.js";

const items = new Map();
const add = (u) => {
  items.set(String(u.id), { id: u.id, title: u.name, note: u.country_name, slug: u.slug || "", website: u.website || "", is_global: Boolean(u.is_global) });
  return html`<button class="btn line small" type="button" data-add="${u.id}">Add to shortlist</button>`;
};
const row = (u) => html`<li><div><h3><a href="/university-detail?slug=${encodeURIComponent(u.slug)}">${u.name}</a></h3>
  <p>${[u.city, u.state_province, u.country_name].filter(Boolean).join(", ")}${u.data_source === "college_scorecard" ? html`. ${number(u.programme_count)} master's programmes, ${number(u.grad_students)} graduate students${u.undergrad_admission_rate === null ? "" : `, admits ${percent(u.undergrad_admission_rate)} of undergraduates`}.` : ""}</p></div>
  <div class="side-note">${u.cost_year_inr ? html`<span>${lakh(u.cost_year_inr)} <small>a year, estimate</small></span>` : ""}${add(u)}</div></li>`;
const worldRow = (u) => html`<li><div><h3><a href="${webLink(u.website)}" target="_blank" rel="noreferrer">${u.name}</a></h3><p>${u.country_name}. Outside our catalogue, so there are no figures.</p></div><div class="side-note">${add(u)}</div></li>`;

on("click", "[data-add]", (el) => addToShortlist(el, items.get(el.dataset.add)));

countries().catch(() => []).then((list) => {
  $("[name=country]").insertAdjacentHTML("beforeend", String(html`${list.map((c) => html`<option value="${c.code}">${c.name}</option>`)}`));
  filterList({
    defaults: { sortBy: "graduates" },
    async load(params) {
      const world = params.get("world") === "1";
      for (const name of ["country", "sortBy", "withData"]) $(`[name=${name}]`).disabled = world;
      if (world) {
        const text = params.get("search") || "";
        if (text.length < 2) return { count: "", rows: empty("Type a name", "Enter at least two letters to search universities worldwide.") };
        const { universities } = await api(`/api/universities/global-search?q=${encodeURIComponent(text)}`);
        return { count: `${universities.length} found worldwide`, rows: universities.length ? html`${universities.map(worldRow)}` : empty("No university found", "Check the spelling, or try part of the name.") };
      }
      const data = await api(`/api/universities?${params}`);
      return {
        ...data,
        count: `${number(data.total)} universit${data.total === 1 ? "y" : "ies"}`,
        rows: data.universities.length ? html`${data.universities.map(row)}` : empty("Nothing matches", 'Try fewer filters, or tick "Search the whole world".'),
      };
    },
  });
});
draw($("#pages"), html``);

// ---- Cost against selectivity ----
let schools;
function plot() {
  if (!schools) return;
  const { state, top } = Object.fromEntries(new FormData($("#map-form")));
  const some = schools.filter((s) => (!state || s.state === state) && (!top || s.cost <= Number(top)));
  if (some.length < 2) {
    $("#map-says").textContent = "";
    draw($("#dots"), empty("Too few to plot", "Choose another state or a higher cost."));
    return;
  }
  const points = some.map((s) => ({ name: s.name, x: s.cost, y: s.rate, href: `/university-detail?slug=${encodeURIComponent(s.slug)}`, note: `${s.state}. ${money(s.cost, "USD")} a year, admits ${percent(s.rate)} of undergraduates, ${number(s.students)} graduate students.` }));
  const mid = { x: middle(points.map((p) => p.x)), y: middle(points.map((p) => p.y)) };
  $("#map-says").textContent = `${number(some.length)} universities. Half cost less than ${money(mid.x, "USD")} a year, and half admit more than ${percent(mid.y)}.`;
  scatter($("#dots"), { points, middle: mid, label: "Universities by yearly cost and admission rate", x: { name: "Cost for a year, with living", format: (n) => `$${Math.round(n / 1000)}k` }, y: { name: "Undergraduate admission rate", format: percent } });
}
on("click", "[data-view]", async (el) => {
  const open = el.dataset.view === "map";
  for (const b of $$("[data-view]")) b.setAttribute("aria-selected", b === el);
  $("#map").hidden = !open;
  $("#browse").hidden = open;
  if (!open || schools) return;
  try {
    ({ points: schools } = await api("/api/universities/map"));
    $("[name=state]").insertAdjacentHTML("beforeend", String(html`${[...new Set(schools.map((s) => s.state))].sort().map((s) => html`<option>${s}</option>`)}`));
    plot();
  } catch (err) {
    failed($("#dots"), err);
  }
});
$("#map-form").addEventListener("input", plot);
$("#map-form").addEventListener("submit", (e) => e.preventDefault());
