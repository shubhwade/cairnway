import { $, api, countries, draw, failed, html, on, post, query, run } from "./core.js";
import { GROUPS, answers, control } from "./fields.js";
import { uploadBox } from "./upload.js";
import { walkTo } from "./scene.js";

const steps = [...GROUPS, { id: "resume", title: "Resume", lead: "Optional. A resume review can move your admit estimate up or down a little." }];
const next = /^\/(?![/\\])/.test(query("next")) ? query("next") : "/dashboard";
let at = 0;
let profile;
let list;

function show() {
  const step = steps[at];
  $("#step-title").textContent = step.title;
  $("#step-lead").textContent = step.lead;
  draw($("#steps"), html`${steps.map((s, i) => html`<button type="button" role="tab" data-step="${i}" aria-selected="${i === at}">${i + 1}. ${s.title}</button>`)}`);
  $("#form").hidden = !step.fields;
  $("#upload").hidden = Boolean(step.fields);
  if (step.fields) draw($("#fields"), html`${step.fields.map((f) => control(f, profile[f.name], list))}`);
  walkTo((at + 1) / steps.length);
  $("#back").disabled = at === 0;
  $("#next").textContent = at === steps.length - 1 ? "See my plan" : "Save and continue";
}
async function save() {
  if (!steps[at].fields) return;
  if (!$("#form").reportValidity()) throw new Error("One answer is outside its limits. Check the marked field.");
  ({ profile } = await api("/api/profile", { method: "PUT", body: answers($("#form")) }));
}
async function finish() {
  await post("/auth/onboarding-complete");
  location.href = next;
}
const go = (button, to) => run(button, async () => {
  await save();
  if (to >= steps.length) return finish();
  at = to;
  show();
  return scrollTo(0, 0);
});

on("click", "[data-step]", (el) => go(el, Number(el.dataset.step)));
$("#back").addEventListener("click", (e) => go(e.target, at - 1));
$("#next").addEventListener("click", (e) => go(e.target, at + 1));
$("#skip").addEventListener("click", (e) => run(e.target, async () => {
  await save();
  await finish();
}));
$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  $("#next").click();
});

Promise.all([api("/api/profile"), countries()]).then(([p, c]) => {
  profile = p.profile;
  list = c;
  uploadBox($("#upload"), (reply) => reply.status !== "failed" && draw($("#upload"), html`<div class="panel"><h3>Resume added</h3><p>${reply.message || "The review is on the Resume check page."}</p></div>`));
  show();
}, (err) => failed($("#fields"), err));
