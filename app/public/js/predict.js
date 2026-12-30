import { $, addToShortlist, ago, api, dialog, draw, empty, failed, html, on, percent, post, run, still, toast } from "./core.js";
import { estimateView } from "./estimate.js";
import { lab } from "./lab.js";
import { chanceAxis } from "./plots.js";

const picked = new Map();
const found = new Map();
let results = {};

function drawPicked() {
  $("#tally").textContent = `${picked.size} of 10`;
  $("#run").disabled = !picked.size;
  draw($("#picked"), picked.size ? html`${[...picked.values()].map((c) => html`<li><div><h3>${c.name}</h3><p>${c.university_name}</p></div><button class="btn line small" type="button" data-drop="${c.id}">Remove</button></li>`)}` : empty("Nothing picked", "Search on the left, then add a few courses."));
}
let timer;
let turn = 0;
async function search(text) {
  const mine = (turn += 1);
  const { courses } = await api(`/api/courses?limit=8&search=${encodeURIComponent(text)}`);
  if (mine !== turn) return;
  courses.forEach((c) => found.set(c.id, c));
  draw($("#found"), courses.length ? html`${courses.map((c) => html`<li><div><h3><a href="/course-detail?id=${c.id}">${c.name}</a></h3><p>${c.university_name}</p></div><button class="btn line small" type="button" data-pick="${c.id}">Add</button></li>`)}` : empty("Nothing matches", "Try a broader subject."));
}
$("#search").addEventListener("input", (e) => {
  clearTimeout(timer);
  timer = setTimeout(() => search(e.target.value.trim()).catch((err) => toast(err.message, "bad")), 250);
});
on("click", "[data-pick]", (el) => {
  if (picked.size >= 10 && !picked.has(Number(el.dataset.pick))) return toast("Ten is the limit for one run. Remove one first.", "bad");
  picked.set(Number(el.dataset.pick), found.get(Number(el.dataset.pick)));
  return drawPicked();
});
on("click", "[data-drop]", (el) => {
  picked.delete(Number(el.dataset.drop));
  drawPicked();
});

async function loadHistory() {
  const { predictions } = await api("/api/predictions");
  draw($("#history"), predictions.length
    ? chanceAxis([...new Map([...predictions].reverse().map((p) => [p.course_id, p])).values()].reverse().slice(0, 10).map((p) => ({ name: p.university_name, href: `/course-detail?id=${p.course_id}`, note: `${p.course_name}, ${ago(p.created_at)}`, chance: p.admit_probability, under: p.admit_category })))
    : empty("None yet", "Your estimates are kept here."));
  return predictions;
}
$("#run").addEventListener("click", (e) => run(e.target, async () => {
  ({ results } = await post("/api/predictions/shortlist", { courseIds: [...picked.keys()] }));
  const rows = Object.values(results).flat().sort((a, b) => b.probability - a.probability);
  draw($("#results"), html`<div class="title"><h2>Your list, from safe to dream</h2><span class="quiet">Build most of a list from Moderate, with one or two Dreams.</span></div>${chanceAxis(rows.map((p) => ({
    name: p.university_name, note: p.course_name, chance: p.probability, under: p.category,
    end: html`<span class="acts"><button class="btn line small" type="button" data-why="${p.id}">See why</button><button class="btn line small" type="button" data-keep="${p.id}">Shortlist</button></span>`,
  })))}`);
  $("#results").hidden = false;
  const basis = await api(`/api/predictions/basis?courses=${[...picked.keys()].join(",")}`);
  lab($("#lab"), basis);
  $("#lab").hidden = false;
  $("#results").scrollIntoView({ behavior: still ? "auto" : "smooth" });
  await loadHistory();
}));
const one = (id) => Object.values(results).flat().find((p) => p.id === Number(id));
on("click", "[data-why]", (el) => dialog(one(el.dataset.why).course_name, estimateView(one(el.dataset.why))));
on("click", "[data-keep]", (el) => {
  const p = one(el.dataset.keep);
  addToShortlist(el, { id: `course-${p.courseId}`, title: `${p.course_name}, ${p.university_name}`, note: `${p.category}, about ${percent(p.probability)}`, slug: p.university_slug });
});

drawPicked();
search("").catch((err) => failed($("#found"), err));
// Someone with earlier estimates can start with the comparison straight away.
async function start() {
  const ids = [...new Set((await loadHistory()).map((p) => p.course_id))].slice(0, 6);
  if (!ids.length || Object.keys(results).length) return;
  lab($("#lab"), await api(`/api/predictions/basis?courses=${ids.join(",")}`));
  $("#lab").hidden = false;
}
start().catch((err) => failed($("#history"), err));
