import { $, addToShortlist, api, draw, empty, failed, html, lakh, money, number, on, percent, post, query, run, toast, webLink } from "./core.js";

const slug = query("slug");
let courses = [];

const courseRow = (c) => html`<li data-name="${c.name.toLowerCase()}"><div><h3><a href="/course-detail?id=${c.id}">${c.name}</a></h3><p>${number(c.graduates_count)} graduates a year${c.stem_designated ? ". Counts as a STEM field" : ""}</p></div><div class="side-note">${c.median_starting_salary_local ? html`${money(c.median_starting_salary_local, "USD")}<small>median pay after 1 year</small>` : html`<small>Pay not published</small>`}</div></li>`;

async function load() {
  if (!slug) return draw($("#body"), empty("Choose a university", "Open one from the list.", ["Universities", "/universities"]));
  const { university: u, courses: found, saved } = await api(`/api/universities/${encodeURIComponent(slug)}`);
  courses = found;
  document.title = `${u.name} · Cairnway`;
  $("#title").textContent = u.name;
  $("#sub").textContent = [u.city, u.state_province, u.country_name].filter(Boolean).join(", ");
  const site = webLink(u.website);
  draw($("#acts"), html`<button class="btn line small" id="save" type="button" aria-pressed="${saved}">${saved ? "Saved" : "Save"}</button><button class="btn ink small" id="add" type="button">Add to shortlist</button>${site ? html`<a class="btn line small" href="${site}" target="_blank" rel="noreferrer">Website</a>` : ""}`);
  $("#save").addEventListener("click", (e) => run(e.target, async () => {
    const reply = await post(`/api/universities/${encodeURIComponent(slug)}/save`);
    e.target.setAttribute("aria-pressed", reply.saved);
    e.target.textContent = reply.saved ? "Saved" : "Save";
    toast(reply.saved ? "Saved" : "Removed from saved");
  }));
  $("#add").addEventListener("click", (e) => addToShortlist(e.target, { id: u.id, title: u.name, note: u.country_name, slug: u.slug, website: site }));

  if (u.data_source !== "college_scorecard") {
    return draw($("#body"), html`<div class="panel"><h2>A directory listing</h2><p style="margin:10px 0 18px;max-width:62ch">No national dataset gives comparable course and cost figures for ${u.country_name}, so we do not show any. Read the courses, fees and deadlines on the university's own site, and use the country guide for visa and living costs.</p><div class="acts">${site ? html`<a class="btn ink small" href="${site}" target="_blank" rel="noreferrer">Open the website</a>` : ""}<a class="btn paper small" href="/country-detail?code=${u.country_code}">${u.country_name} guide</a></div></div>`);
  }
  return draw($("#body"), html`
    <dl class="facts">
      <div><dt>Graduate students</dt><dd>${number(u.grad_students)}</dd></div>
      <div><dt>Undergraduate admission rate</dt><dd>${percent(u.undergrad_admission_rate)}<small>No graduate rate is published nationally</small></dd></div>
      <div><dt>Estimated cost for a year</dt><dd>${lakh(u.cost_year_inr)}<small>${money(u.undergrad_tuition_local, "USD")} tuition and ${money(u.living_cost_local, "USD")} living</small></dd></div>
      <div><dt>Type</dt><dd style="text-transform:capitalize">${u.university_type || "Not published"}</dd></div>
    </dl>
    <p class="quiet" style="margin-top:20px">Tuition is the out-of-state undergraduate price. Master's fees differ by programme, so confirm them with the department. Source: <a href="https://collegescorecard.ed.gov/school/?${u.college_scorecard_id}" target="_blank" rel="noreferrer">College Scorecard</a>.</p>
    <section><div class="title"><h2>${number(courses.length)} master's programmes</h2><label class="field"><span class="quiet">Find a programme</span><input type="search" id="narrow" /></label></div><ul class="list" id="courses">${courses.map(courseRow)}</ul></section>`);
}
on("input", "#narrow", (el) => {
  const text = el.value.toLowerCase();
  for (const li of $("#courses").children) li.hidden = !li.dataset.name.includes(text);
});
load().catch((err) => failed($("#body"), err));
