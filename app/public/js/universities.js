import { $, addToShortlist, api, countries, draw, empty, html, lakh, number, on, percent, webLink } from "./core.js";
import { filterList } from "./filters.js";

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
