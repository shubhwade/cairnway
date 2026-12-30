import { $, addToShortlist, api, day, dialog, draw, empty, failed, html, lakh, me, money, number, on, onSubmit, post, query, run, still, toast, webLink } from "./core.js";
import { estimateView } from "./estimate.js";

const id = Number(query("id"));

const outcomes = (rows) =>
  rows.length
    ? html`<div class="scroll"><table><caption>Reported by students, not checked by us.</caption><thead><tr><th>Result</th><th class="num">GPA of 4</th><th class="num">GRE</th><th class="num">Work years</th><th>Intake</th><th>Reported</th></tr></thead><tbody>${rows.slice(0, 20).map((d) => html`<tr><td style="text-transform:capitalize">${d.result}</td><td class="num">${d.gpa_forty ?? "–"}</td><td class="num">${d.gre_total ?? "–"}</td><td class="num">${d.work_exp_years ?? "–"}</td><td>${d.semester_applied || "–"}</td><td>${day(d.submitted_at)}</td></tr>`)}</tbody></table></div>`
    : empty("No results reported yet", "From five reports up, outcomes from students with a similar GPA start to count in the estimate.");

const reloadOutcomes = async () => draw($("#outcomes"), outcomes((await api(`/api/courses/${id}/crowdsourced`)).dataPoints));

async function load() {
  if (!id) return draw($("#body"), empty("Choose a course", "Open one from the list.", ["Courses", "/courses"]));
  const { course: c, saved } = await api(`/api/courses/${id}`);
  document.title = `${c.name}, ${c.university_name} · Cairnway`;
  $("#title").textContent = c.name;
  draw($("#sub"), html`Master's degree at <a href="/university-detail?slug=${encodeURIComponent(c.university_slug)}">${c.university_name}</a>, ${[c.city, c.state_province].filter(Boolean).join(", ")}`);
  draw($("#acts"), html`<button class="btn line small" id="save" type="button" aria-pressed="${saved}">${saved ? "Saved" : "Save"}</button><button class="btn line small" id="add" type="button">Add to shortlist</button><button class="btn ink small" id="estimate" type="button">Estimate my chances</button>`);
  const site = webLink(c.website);
  draw($("#body"), html`
    <div id="result" aria-live="polite"></div>
    <dl class="facts">
      <div><dt>Median pay 1 year after</dt><dd>${money(c.median_starting_salary_local, "USD")}<small>${c.median_starting_salary_local ? `${lakh(c.median_starting_salary_local * c.exchange_rate_to_inr)} a year` : "Too few graduates to report"}</small></dd></div>
      <div><dt>Median pay 4 years after</dt><dd>${money(c.median_salary_4yr_local, "USD")}<small>${c.median_salary_4yr_local ? `${lakh(c.median_salary_4yr_local * c.exchange_rate_to_inr)} a year` : "Too few graduates to report"}</small></dd></div>
      <div><dt>Estimated cost for a year</dt><dd>${lakh(c.coa_total_inr)}<small>${c.coa_total_local ? `${money(c.coa_total_local, "USD")}, tuition and living` : "The university did not report a cost"}</small></dd></div>
      <div><dt>Graduates in a year</dt><dd>${number(c.graduates_count)}<small>The higher of the last two years</small></dd></div>
    </dl>
    <div class="split" style="margin-top:44px">
      <section><div class="title"><h2>What happened to applicants</h2><button class="btn line small" id="report" type="button">Add your result</button></div><div id="outcomes" aria-busy="true"><div class="ghost"></div></div></section>
      <section class="panel"><h2>Read these figures with care</h2><ul class="prose">
        <li>Pay covers graduates who had US federal student aid. International students cannot get it, so they are mostly missing.</li>
        <li>Cost uses the undergraduate out-of-state price plus off-campus living. Confirm the master's fee${site ? html` on the <a href="${site}" target="_blank" rel="noreferrer">university's site</a>` : " with the university"}.</li>
        <li>${c.stem_designated ? "This falls in a field series on the US STEM list, which can allow a longer work period after study. Confirm the exact programme code with the university." : "We could not confirm that this is on the US STEM list. Ask the university for its programme code."}</li>
        <li>Field code (CIP): ${c.cip_code}. Source: <a href="https://collegescorecard.ed.gov/data/" target="_blank" rel="noreferrer">College Scorecard</a>.</li>
      </ul></section>
    </div>`);
  $("#save").addEventListener("click", (e) => run(e.target, async () => {
    const reply = await post(`/api/courses/${id}/save`);
    e.target.setAttribute("aria-pressed", reply.saved);
    e.target.textContent = reply.saved ? "Saved" : "Save";
    toast(reply.saved ? "Saved" : "Removed from saved");
  }));
  $("#add").addEventListener("click", (e) => addToShortlist(e.target, { id: `course-${id}`, title: `${c.name}, ${c.university_name}`, note: "Master's in the USA", slug: c.university_slug }));
  $("#estimate").addEventListener("click", (e) => run(e.target, async () => {
    const { prediction } = await post("/api/predictions", { courseId: id });
    draw($("#result"), html`<section class="panel" style="margin-bottom:44px"><h2>Your admit estimate</h2>${estimateView(prediction)}</section>`);
    $("#result").scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
  }));
  await reloadOutcomes();
  if (query("estimate") && (await me())) $("#estimate").click();
  return null;
}
on("click", "#report", async () => {
  if (!(await me())) {
    location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
    return;
  }
  dialog("Add your result", html`<form id="outcome" class="stack"><p>Shown without your name. You can report one result for each course, and a new one replaces it.</p>
    <fieldset class="picks"><legend>Result</legend>${["admit", "reject", "waitlist"].map((r) => html`<label><input type="radio" name="result" value="${r}" required />${{ admit: "Admitted", reject: "Rejected", waitlist: "Waitlisted" }[r]}</label>`)}</fieldset>
    <div class="fields"><label class="field"><span>GPA out of 4</span><input name="gpa_forty" type="number" min="0" max="4" step="any" /></label><label class="field"><span>GRE total</span><input name="gre_total" type="number" min="260" max="340" /></label><label class="field"><span>IELTS</span><input name="ielts_score" type="number" min="0" max="9" step="0.5" /></label><label class="field"><span>Work, in years</span><input name="work_exp_years" type="number" min="0" max="50" step="any" /></label><label class="field"><span>Intake</span><input name="semester_applied" maxlength="40" placeholder="Fall 2027" /></label></div>
    <button class="btn ink" type="submit">Add result</button></form>`);
});
onSubmit("#outcome", async (values, form) => {
  await post(`/api/courses/${id}/crowdsource`, values);
  form.closest("dialog").close();
  toast("Thank you. Your result is listed.");
  await reloadOutcomes();
});
load().catch((err) => failed($("#body"), err));
