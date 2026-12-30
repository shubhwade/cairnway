import { $, $$, addToShortlist, api, count, day, dialog, draw, empty, failed, html, lakh, me, money, number, percent, on, onSubmit, post, query, run, still, toast, webLink } from "./core.js";
import { estimateView } from "./estimate.js";
import { middle, payback, shareBelow } from "./odds.js";
import { scatter } from "./plots.js";

const id = Number(query("id"));

const outcomes = (rows) =>
  rows.length
    ? html`<div class="scroll"><table><caption>Reported by students, not checked by us.</caption><thead><tr><th>Result</th><th class="num">GPA of 4</th><th class="num">GRE</th><th class="num">Work years</th><th>Intake</th><th>Reported</th></tr></thead><tbody>${rows.slice(0, 20).map((d) => html`<tr><td style="text-transform:capitalize">${d.result}</td><td class="num">${d.gpa_forty ?? "–"}</td><td class="num">${d.gre_total ?? "–"}</td><td class="num">${d.work_exp_years ?? "–"}</td><td>${d.semester_applied || "–"}</td><td>${day(d.submitted_at)}</td></tr>`)}</tbody></table></div>`
    : empty("No results reported yet", "From five reports up, outcomes from students with a similar GPA start to count in the estimate.");

const reloadOutcomes = async () => draw($("#outcomes"), outcomes((await api(`/api/courses/${id}/crowdsourced`)).dataPoints));

const short = (n) => `$${Math.round(n / 1000)}k`;
async function analysis(c) {
  const [{ peers }, user] = await Promise.all([api(`/api/courses/${id}/peers`), me()]);
  const profile = user ? (await api("/api/profile")).profile : {};
  against(c, peers);
  free(c, peers, profile);
}

/** This programme among every university that teaches the same field. */
function against(c, peers) {
  const show = (year) => {
    const key = year === 4 ? "pay4" : "pay1";
    const points = peers.filter((p) => p.cost && p[key]).map((p) => ({ name: p.university, x: p.cost, y: p[key], hot: p.id === id, href: `/course-detail?id=${p.id}`, note: `${money(p.cost, "USD")} a year. Median pay ${money(p[key], "USD")}.` }));
    for (const b of $$("[data-year]")) b.setAttribute("aria-pressed", Number(b.dataset.year) === year);
    if (points.length < 3) {
      $("#says").textContent = "";
      draw($("#peers"), empty("Too few to compare", "Fewer than three universities report both cost and pay for this field."));
      return;
    }
    const mid = { x: middle(points.map((p) => p.x)), y: middle(points.map((p) => p.y)) }, own = points.find((p) => p.hot);
    const better = own && points.filter((p) => p.x < own.x && p.y > own.y).length;
    $("#says").textContent = own
      ? `It pays more than ${percent(shareBelow(points.map((p) => p.y), own.y))} of the ${points.length} programmes in this field and costs more than ${percent(shareBelow(points.map((p) => p.x), own.x))}. ${better ? `${better} cost${better === 1 ? "s" : ""} less and pay${better === 1 ? "s" : ""} more.` : "None costs less and pays more."}`
      : `This programme does not report ${c.coa_total_local ? "pay" : "its cost"}, so it is not on the plot. Half of the ${points.length} others pay more than ${money(mid.y, "USD")}.`;
    scatter($("#peers"), { points, middle: mid, label: `${points.length} programmes in ${c.name}, by yearly cost and median pay`, x: { name: "Cost for a year, with living", format: short }, y: { name: `Median pay after ${year === 4 ? "four years" : "one year"}`, format: short } });
  };
  draw($("#against"), html`<div class="title"><h2>Against the same field elsewhere</h2><div class="choices"><button type="button" data-year="1">After 1 year</button><button type="button" data-year="4">After 4 years</button></div></div><p id="says" style="max-width:70ch;margin-bottom:14px"></p><div id="peers"></div>`);
  for (const b of $$("[data-year]")) b.addEventListener("click", () => show(Number(b.dataset.year)));
  show(1);
}

/** How long the loan would last, in three futures. */
function free(c, peers, profile) {
  if (!c.coa_total_inr) return draw($("#free"), html`<h2>When would the loan be gone?</h2><p style="margin-top:10px">This university does not report a cost, so this cannot be worked out. Use the <a href="/finance">loan calculator</a> with the fee it quotes you.</p>`);
  const usual = c.median_starting_salary_local || middle(peers.map((p) => p.pay1)) || 70000, xr = c.exchange_rate_to_inr;
  const slide = (name, label, min, max, step, value) => html`<label class="slide"><span>${label} <output></output></span><input name="${name}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" /></label>`;
  draw($("#free"), html`<h2>When would the loan be gone?</h2><div class="split even" style="margin-top:14px"><form>${slide("savings", "Your savings", 0, 100, 1, Math.min(100, profile.savings_lakhs || 10))}${slide("rate", "Interest rate", 7, 16, 0.25, 10.5)}${slide("share", "Share of pay for the loan", 10, 60, 5, 30)}${slide("pay", "Pay in the US, a year", 30000, 200000, 1000, Math.min(200000, Math.round(usual / 1000) * 1000))}${slide("home", "Pay if you return to India", 4, 60, 1, 12)}</form>
    <div><dl class="facts"><div><dt>You would borrow</dt><dd data-borrow></dd></div><div><dt>Owed when payments start</dt><dd data-owed></dd></div></dl><div class="futures" aria-live="polite"></div><p class="quiet" style="margin-top:18px">Two years at this course's yearly cost, savings used first, six months to find work, pay before tax. The US figure starts at ${c.median_starting_salary_local ? "this programme's" : "this field's"} median. The return salary is only a starting value, so set your own.</p></div></div>`);
  const form = $("#free form"), futures = $(".futures");
  const span = (m) => (m === null ? "Never at this rate" : m === 0 ? "No loan needed" : m < 12 ? `${m} months` : `${(m / 12).toFixed(1).replace(".0", "")} years`);
  const work = () => {
    const v = Object.fromEntries([...new FormData(form)].map(([k, n]) => [k, Number(n)]));
    const says = [lakh(v.savings * 1e5), `${v.rate.toFixed(2)}%`, `${v.share}%`, money(v.pay, "USD"), `${lakh(v.home * 1e5)} a year`];
    $$("output", form).forEach((o, i) => (o.textContent = says[i]));
    const plan = (pay) => payback({ costYear: c.coa_total_inr, savings: v.savings * 1e5, rate: v.rate, share: v.share / 100, pay });
    const rows = [["Working in the US", plan(v.pay * xr)], ["In the US, on a quarter less", plan(v.pay * xr * 0.75)], ["Back in India", plan(v.home * 1e5)]];
    count($("[data-borrow]"), rows[0][1].borrow, lakh);
    count($("[data-owed]"), rows[0][1].owed, lakh);
    draw(futures, html`${rows.map(([name, p]) => html`<div class="${p.months === null ? "never" : ""}"><b>${name}</b><span>${span(p.months)}</span><i><u style="width:${p.months === null ? 100 : Math.min(100, (p.months / 240) * 100)}%"></u></i></div>`)}<p class="scale-ends"><span>Now</span><span>10 years</span><span>20</span></p>`);
  };
  form.addEventListener("input", work);
  form.addEventListener("submit", (e) => e.preventDefault());
  return work();
}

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
    <section id="against"></section>
    <section id="free" class="panel"></section>
    <div class="split" style="margin-top:52px">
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
  await Promise.all([reloadOutcomes(), analysis(c)]);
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
