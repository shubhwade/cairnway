import { $, addToShortlist, ago, api, dialog, draw, empty, failed, html, on, percent, post, run, still, toast } from "./core.js";
import { estimateView } from "./estimate.js";
import { lab } from "./lab.js";

const picked = new Map();
const found = new Map();
let results = {};
const ADVICE = { Safety: "Likely, if the course suits you.", Moderate: "A fair chance. Build most of your list here.", Reach: "Possible, but plan for a no.", Dream: "Apply to one or two at most." };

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
    ? html`${predictions.slice(0, 20).map((p) => html`<li><div><h3><a href="/course-detail?id=${p.course_id}">${p.course_name}</a></h3><p>${p.university_name}, ${ago(p.created_at)}</p></div><div class="side-note">${percent(p.admit_probability)}<span class="tag ${p.admit_category}">${p.admit_category}</span></div></li>`)}`
    : empty("None yet", "Your estimates are kept here."));
}
$("#run").addEventListener("click", (e) => run(e.target, async () => {
  ({ results } = await post("/api/predictions/shortlist", { courseIds: [...picked.keys()] }));
  draw($("#results"), html`<h2 style="margin-bottom:8px">Your list, from safe to dream</h2>${Object.entries(results).filter(([, list]) => list.length).map(([name, list]) => html`<h3 style="margin:28px 0 10px"><span class="tag ${name}">${name}</span> <span class="quiet">${ADVICE[name]}</span></h3><ul class="list">${list.map((p) => html`<li><div><h3>${p.course_name}</h3><p>${p.university_name}</p></div><div class="side-note">About ${percent(p.probability)}<span class="acts"><button class="btn line small" type="button" data-why="${p.id}">See why</button><button class="btn line small" type="button" data-keep="${p.id}">Add to shortlist</button></span></div></li>`)}</ul>`)}`);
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
loadHistory().catch((err) => failed($("#history"), err));
