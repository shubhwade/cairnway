import { api, empty, html, lakh, money, number } from "./core.js";
import { filterList } from "./filters.js";

const row = (c) => html`<li><div><h3><a href="/course-detail?id=${c.id}">${c.name}</a></h3><p>${c.university_name}, ${[c.city, c.state_province].filter(Boolean).join(", ")}</p>${c.stem_designated ? html`<span class="tag">STEM field</span>` : ""}</div>
  <div class="side-note">${c.median_starting_salary_local ? html`<span>${money(c.median_starting_salary_local, "USD")} <small>median pay after 1 year</small></span>` : html`<small>Pay not published</small>`}<small>${c.coa_total_inr ? `About ${lakh(c.coa_total_inr)} a year` : "Cost not published"}</small></div></li>`;

filterList({
  defaults: { sortBy: "graduates" },
  async load(params) {
    const data = await api(`/api/courses?${params}`);
    return { ...data, count: `${number(data.total)} programme${data.total === 1 ? "" : "s"}`, rows: data.courses.length ? html`${data.courses.map(row)}` : empty("Nothing matches", "Try a broader subject, or remove a filter.") };
  },
});
