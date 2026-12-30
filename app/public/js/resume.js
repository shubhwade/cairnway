import { $, ago, api, confirmFirst, draw, empty, failed, html, keepsHere, on, post, query, run, toast } from "./core.js";
import { bars } from "./charts.js";
import { uploadBox } from "./upload.js";

let current = Number(query("id")) || null;

async function review() {
  if (!current) return draw($("#review"), empty("No resume yet", "Add a PDF and the review appears here."));
  const { resume: r, ai } = await api(`/api/resumes/${current}`);
  if (!ai) return draw($("#review"), html`<div class="panel"><h2>${r.file_name}</h2><p style="margin-top:10px">${r.ai_feedback_summary || "This file could not be read."}</p></div>`);
  return draw($("#review"), html`<div class="title"><h2>${r.file_name}</h2><strong class="big-number">${Math.round(ai.overallScore)}</strong></div><p>${ai.summary}</p><p class="quiet" style="margin:8px 0 24px">${ai.source === "rules" ? "Reviewed by fixed rules." : `Reviewed with help from ${ai.source}.`} The score is for your own progress, not something a university uses.</p>
    ${bars([["Academics", ai.academicScore], ["Skills", ai.skillsScore], ["Experience", ai.experienceScore], ["Presentation", ai.presentationScore]].filter(([, v]) => v !== undefined).map(([name, value]) => ({ name, value: Math.round(value) })))}
    <h3 style="margin:34px 0 4px">Fix first</h3>${ai.possibleScore > ai.overallScore ? html`<p style="margin-bottom:14px">All of these together would take the score from ${Math.round(ai.overallScore)} to about <b>${ai.possibleScore}</b>.</p>` : ""}${ai.weaknesses.length ? html`<ul class="list">${ai.weaknesses.map((w) => html`<li><div><h3>${w.point}</h3><p>${w.detail}</p>${w.fix ? html`<p><b>Do this:</b> ${w.fix}</p>` : ""}</div>${w.gain > 0 ? html`<div class="side-note">+${w.gain}<small>on its own</small></div>` : ""}</li>`)}</ul>` : html`<p>No common gaps were found.</p>`}
    ${ai.strengths.length ? html`<h3 style="margin:34px 0 4px">Already working</h3><ul class="list">${ai.strengths.map((s) => html`<li><div><h3>${s.point}</h3><p>${s.detail}</p></div></li>`)}</ul>` : ""}
    ${ai.skillsFound.length ? html`<h3 style="margin:34px 0 10px">Skills found</h3><p class="tags">${ai.skillsFound.map((s) => html`<span class="tag">${s}</span>`)}</p>` : ""}`);
}
async function load() {
  const { resumes } = await api("/api/resumes");
  if (!resumes.some((r) => r.id === current)) current = (resumes.find((r) => r.is_primary) || resumes[0])?.id || null;
  draw($("#list"), resumes.length ? html`${resumes.map((r) => html`<li data-id="${r.id}"><div><h3><a href="?id=${r.id}" data-open>${r.file_name}</a></h3><p>Added ${ago(r.uploaded_at)}${r.is_primary ? ". Used in your estimates" : ""}</p><div class="acts" style="margin-top:10px">${r.is_primary ? "" : html`<button class="btn line small" type="button" data-primary>Use in estimates</button>`}${keepsHere ? "" : html`<button class="btn line small" type="button" data-again>Review again</button><a class="btn line small" href="/api/resumes/${r.id}/file" download>Download</a>`}<button class="btn line small" type="button" data-remove>Delete</button></div></div><div class="side-note">${r.ai_score_overall === null ? html`<span class="tag failed">Not read</span>` : Math.round(r.ai_score_overall)}</div></li>`)}` : html`<li>Nothing here yet.</li>`);
  await review();
}
const idOf = (el) => Number(el.closest("[data-id]").dataset.id);
on("click", "[data-open]", (el, e) => {
  e.preventDefault();
  current = idOf(el);
  history.replaceState(null, "", `?id=${current}`);
  run(null, review);
});
on("click", "[data-primary]", (el) => run(el, async () => {
  await api(`/api/resumes/${idOf(el)}/primary`, { method: "PUT" });
  toast("Your estimates will use this one");
  await load();
}));
on("click", "[data-again]", (el) => run(el, async () => {
  current = idOf(el);
  await post(`/api/resumes/${current}/reanalyze`);
  toast("Reviewed again");
  await load();
}));
on("click", "[data-remove]", async (el) => {
  if (!(await confirmFirst("Delete this resume?", "The file and its review are erased.", "Delete resume"))) return;
  run(el, async () => {
    await api(`/api/resumes/${idOf(el)}`, { method: "DELETE" });
    toast("Deleted");
    await load();
  });
});
uploadBox($("#upload"), async (reply) => {
  current = reply.resumeId;
  await load();
});
load().catch((err) => failed($("#review"), err));
