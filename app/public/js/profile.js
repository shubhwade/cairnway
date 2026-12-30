import { $, api, countries, dialog, draw, failed, html, me, onSubmit, post, toast } from "./core.js";
import { GROUPS, answers, control } from "./fields.js";
import { bars } from "./charts.js";

const form = $("#form");
const PARTS = [["Academics", "academic_score", "academics"], ["Tests", "test_score", "tests"], ["Finances", "financial_health_score", "finance"], ["Research", "research_score", "research"], ["Work", "work_exp_score", "work"], ["Activities", "extracurric_score", "extracurric"]];
let weights;
const scores = (p) => {
  $("#overall").textContent = Math.round(p.overall_profile_score || 0);
  const left = PARTS.map(([name, key, w]) => ({ name, left: weights[w] * (100 - (p[key] || 0)) })).sort((a, b) => b.left - a.left)[0];
  draw($("#room"), html`<h3 style="margin-top:28px">Where the points are</h3><p class="quiet" style="margin:4px 0 14px">Each block is as wide as its weight. The dark part is what you have.</p><div class="weights">${PARTS.map(([name, key, w]) => html`<div style="flex:${weights[w] * 100};--n:${p[key] || 0}" title="${name}: ${Math.round(weights[w] * (p[key] || 0))} of ${Math.round(weights[w] * 100)}"><i></i><span>${name}</span></div>`)}</div><p style="margin-top:14px">Most room: <b>${left.name.toLowerCase()}</b>, with ${Math.round(left.left)} points still to earn.</p>`);
  draw($("#scores"), bars([["Academics", p.academic_score], ["Tests", p.test_score], ["Work", p.work_exp_score], ["Research", p.research_score], ["Activities", p.extracurric_score], ["Finances", p.financial_health_score]].map(([name, v]) => ({ name, value: Math.round(v || 0) }))));
};

Promise.all([api("/api/profile"), countries()]).then(([{ profile, weights: w }, list]) => {
  weights = w;
  draw(form, html`${GROUPS.map((g) => html`<section id="${g.id}"><h2>${g.title}</h2><p class="quiet" style="margin:6px 0 18px">${g.lead}</p><div class="fields">${g.fields.map((f) => control(f, profile[f.name], list))}</div></section>`)}`);
  scores(profile);
}, (err) => failed(form, err));

onSubmit("#form", async () => {
  const { profile } = await api("/api/profile", { method: "PUT", body: answers(form) });
  scores(profile);
  toast("Profile saved");
});
$("#delete").addEventListener("click", async () => {
  const { email } = await me();
  dialog("Delete your account?", html`<form id="gone" class="stack"><p>Type <b>${email}</b> to confirm. Everything you saved will be erased.</p><label class="field"><span>Your email</span><input name="confirm" autocomplete="off" required /></label><button class="btn red" type="submit">Delete everything</button></form>`);
});
onSubmit("#gone", async (values) => {
  await post("/auth/delete-account", values);
  location.href = "/";
});
