import { $, api, draw, empty, failed, html, lakh, me, percent, query, shortlist, toast, webLink } from "./core.js";
import { bars } from "./charts.js";
import { chances, fundsOf, planFacts } from "./lab.js";
import { chanceAxis, costBars } from "./plots.js";

async function load() {
  const [user, { profile }, complete, { resumes }, { predictions }, { matched }, saved, board, loans] = await Promise.all([
    me(), api("/api/profile"), api("/api/profile/completeness"), api("/api/resumes"), api("/api/predictions"), api("/api/scholarships/matched"),
    api("/api/scholarships?saved=1&limit=1"), shortlist.load(), api("/api/loans"),
  ]);
  if (user?.name) $("#hello").textContent = `${user.name.split(" ")[0]}'s plan`;
  const onBoard = Object.values(board).flat().length, read = resumes.find((r) => r.analysis_status === "done");
  const best = Math.max(0, ...predictions.map((p) => p.admit_probability));
  const steps = [
    { name: "Profile", value: `${complete.percent}% filled in`, href: "/profile", done: complete.percent >= 75, todo: `Still to add: ${complete.missing.slice(0, 3).join(", ").toLowerCase()}.`, act: "Complete your profile" },
    { name: "Resume", value: read && `${Math.round(read.ai_score_overall)} of 100`, href: "/resume", done: Boolean(read), todo: "See what a reviewer would question.", act: "Add a resume" },
    { name: "Admit estimate", value: `Best ${percent(best)}`, href: "/predict", done: predictions.length > 0, todo: "See which courses are safe and which are a reach.", act: "Estimate a course" },
    { name: "Scholarships", value: `${saved.total} saved`, href: "/scholarships?view=matched", done: saved.total > 0, todo: "Save one you would apply for.", act: "See your matches" },
    { name: "Loan plan", value: profile.max_loan_lakhs > 0 ? `Up to ${lakh(profile.max_loan_lakhs * 1e5)}` : "Compared", href: "/finance", done: profile.max_loan_lakhs > 0 || loans.loans.length > 0, todo: "Work out a loan you could repay, and save it as your limit.", act: "Plan the loan" },
    { name: "Shortlist", value: `${onBoard} course${onBoard === 1 ? "" : "s"}`, href: "/shortlist", done: onBoard > 0, todo: "Put your first university on the board.", act: "Open the shortlist" },
  ];
  const left = steps.find((s) => !s.done), done = steps.filter((s) => s.done).length;
  draw($("#count"), html`${done} of ${steps.length} done<i>${steps.map((s) => html`<u class="${s.done ? "set" : ""}"></u>`)}</i>`);
  draw($("#next"), html`<h2>${left ? `Next: ${left.name.toLowerCase()}` : "All six are done"}</h2><p>${left ? left.todo : "Move your shortlist along, and check each deadline on the university's own page."}</p><a class="btn ink" href="${left ? left.href : "/shortlist"}">${left ? left.act : "Open the shortlist"}</a>`);
  draw($("#steps"), html`${steps.map((s) => html`<li><a class="${s.done ? "set" : s === left ? "now" : ""}" href="${s.href}"><i></i><b>${s.name}</b><span>${s.done ? s.value : s === left ? "Next" : "Not started"}</span></a></li>`)}`);

  draw($("#scores"), bars([["Academics", profile.academic_score], ["Tests", profile.test_score], ["Work", profile.work_exp_score], ["Research", profile.research_score], ["Activities", profile.extracurric_score], ["Finances", profile.financial_health_score]].map(([name, v]) => ({ name, value: Math.round(v || 0) }))));

  // Each course once, with today's profile.
  const ids = [...new Set(predictions.map((p) => p.course_id))].slice(0, 6);
  const basis = ids.length ? await api(`/api/predictions/basis?courses=${ids.join(",")}`) : { profile, courses: [] };
  planFacts($("#facts"), basis, profile.overall_profile_score);
  const now = chances(basis);
  draw($("#estimates"), ids.length
    ? chanceAxis(basis.courses.map((c, i) => ({ name: c.university, href: `/course-detail?id=${c.id}`, note: c.name, chance: now[i] })).sort((a, b) => b.chance - a.chance))
    : empty("No estimates yet", "Pick a course and see each step of the estimate.", ["Estimate a course", "/predict"]));
  const priced = basis.courses.filter((c) => c.costYear).map((c) => ({ name: c.university, cost: c.costYear * 2 })).sort((a, b) => a.cost - b.cost);
  draw($("#costs"), priced.length ? costBars(priced, fundsOf(basis.profile), lakh) : empty("Nothing to compare yet", "The cost of each course you estimate shows here, against your own money."));
  draw($("#awards"), matched.length
    ? html`${matched.slice(0, 4).map((s) => html`<li><div><h3><a href="${webLink(s.application_url)}" target="_blank" rel="noreferrer">${s.name}</a></h3><p>${s.provider}. ${s.reasons[0]}.</p></div>${s.saved ? html`<span class="tag done">Saved</span>` : ""}</li>`)}`
    : empty("No matches", "Add your target countries and degree to find some.", ["Edit profile", "/profile#targets"]));
  draw($("#resumes"), resumes.length
    ? html`${resumes.slice(0, 3).map((r) => html`<a href="/resume?id=${r.id}"><div><h3>${r.file_name}</h3><p>${r.is_primary ? "Used in your estimates" : "Not used in estimates"}</p></div><div class="side-note">${r.ai_score_overall === null ? html`<span class="tag failed">Not read</span>` : `${Math.round(r.ai_score_overall)} of 100`}</div></a>`)}`
    : empty("No resume yet", "The review checks what a reader looks for first.", ["Add a resume", "/resume"]));
}

if (query("verified")) toast("Your email is confirmed");
load().catch((err) => failed($("#next"), err));
