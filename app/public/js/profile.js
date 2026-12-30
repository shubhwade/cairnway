import { $, api, countries, dialog, draw, failed, html, me, onSubmit, post, toast } from "./core.js";
import { GROUPS, answers, control } from "./fields.js";
import { bars } from "./charts.js";

const form = $("#form");
const scores = (p) => {
  $("#overall").textContent = Math.round(p.overall_profile_score || 0);
  draw($("#scores"), bars([["Academics", p.academic_score], ["Tests", p.test_score], ["Work", p.work_exp_score], ["Research", p.research_score], ["Activities", p.extracurric_score], ["Finances", p.financial_health_score]].map(([name, v]) => ({ name, value: Math.round(v || 0) }))));
};

Promise.all([api("/api/profile"), countries()]).then(([{ profile }, list]) => {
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
