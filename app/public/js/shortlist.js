import Sortable from "../vendor/sortable.esm.js";
import { $, $$, COLUMNS, api, dialog, draw, failed, html, lakh, on, percent, onSubmit, run, shortlist, still, toast, webLink } from "./core.js";

import { chances } from "./lab.js";
import { payback } from "./odds.js";

let state;
/** Every course card in one table, with the best figure in each column marked. */
async function together() {
  const cards = COLUMNS.flatMap((stage) => state[stage].map((item) => ({ stage, id: Number(item.id.match(/^course-(\d+)$/)?.[1]) }))).filter((c) => c.id);
  if (cards.length < 2) return draw($("#together"), html`<h2>Side by side</h2><p style="margin-top:8px;color:var(--soft)">Add two or more courses from <a href="/predict">Admit estimate</a> or a course page, and their chance, cost, pay and loan are compared here.</p>`);
  const basis = await api(`/api/predictions/basis?courses=${cards.slice(0, 12).map((c) => c.id).join(",")}`);
  const odds = chances(basis), stage = new Map(cards.map((c) => [c.id, c.stage]));
  const rows = basis.courses.map((c, i) => {
    const loan = c.costYear && c.pay1 ? payback({ costYear: c.costYear, savings: (basis.profile.savings_lakhs || 0) * 1e5, rate: 10.5, share: 0.3, pay: c.pay1 }) : null;
    return { ...c, stage: stage.get(c.id), chance: odds[i], cost: c.costYear ? c.costYear * 2 : null, months: loan ? loan.months ?? Infinity : null };
  }).sort((a, b) => b.chance - a.chance);
  const best = (key, most) => {
    const known = rows.map((r) => r[key]).filter((v) => v !== null && Number.isFinite(v));
    return most ? Math.max(...known) : Math.min(...known);
  };
  const top = { chance: best("chance", true), cost: best("cost"), pay1: best("pay1", true), months: best("months") };
  const cell = (r, key, text) => html`<td class="num ${r[key] === top[key] ? "best" : ""}">${r[key] === null ? "Not published" : text(r[key])}</td>`;
  return draw($("#together"), html`<h2>Side by side</h2><p class="quiet" style="margin:6px 0 16px">The best figure in each column is marked. Loan time uses your savings, 10.5% interest and 30% of US pay before tax.</p><div class="scroll"><table class="abreast"><thead><tr><th>Course</th><th>Stage</th><th class="num">Chance</th><th class="num">Two years</th><th class="num">Pay after 1 year</th><th class="num">Loan gone in</th></tr></thead><tbody>${rows.map((r) => html`<tr><th scope="row"><a href="/course-detail?id=${r.id}">${r.university}</a><small>${r.name}</small></th><td>${r.stage}</td>${cell(r, "chance", percent)}${cell(r, "cost", lakh)}${cell(r, "pay1", lakh)}${cell(r, "months", (m) => (Number.isFinite(m) ? (m ? `${(m / 12).toFixed(1)} years` : "No loan") : "Never"))}</tr>`)}</tbody></table></div>`);
}
const place = (id) => {
  for (const column of COLUMNS) {
    const index = state[column].findIndex((i) => i.id === id);
    if (index >= 0) return { column, index, item: state[column][index] };
  }
  return null;
};
const card = (item, column) => {
  const site = webLink(item.website);
  const link = item.slug && !item.is_global ? `/university-detail?slug=${encodeURIComponent(item.slug)}` : site;
  return html`<article data-id="${item.id}"><h3>${link ? html`<a href="${link}">${item.title}</a>` : item.title}</h3>${item.note ? html`<p>${item.note}</p>` : ""}<div class="acts"><select aria-label="Move ${item.title}" data-move>${COLUMNS.map((c) => html`<option ${c === column ? "selected" : ""}>${c}</option>`)}</select><button type="button" data-edit>Note</button><button type="button" data-remove aria-label="Remove ${item.title}">Remove</button></div></article>`;
};
function show() {
  draw($("#board"), html`${COLUMNS.map((c) => html`<section aria-label="${c}"><header><h2>${c}</h2><span class="quiet">${state[c].length}</span></header><div class="cards" data-column="${c}">${state[c].map((i) => card(i, c))}</div></section>`)}`);
  for (const el of $$(".cards")) {
    Sortable.create(el, { group: "plan", animation: still ? 0 : 180, filter: "select,button", preventOnFilter: false, delay: 150, delayOnTouchOnly: true, onEnd: (e) => {
      if (e.from === e.to && e.oldIndex === e.newIndex) return;
      move(e.item.dataset.id, e.to.dataset.column, e.newIndex);
    } });
  }
}
/** Shows a change at once, and puts the board back if it could not be saved. */
const change = (edit) => run(null, async () => {
  const before = structuredClone(state);
  edit();
  show();
  try {
    await shortlist.save(state);
    together().catch(() => {});
  } catch (err) {
    state = before;
    show();
    throw err;
  }
});
const move = (id, column, index = 0) => change(() => {
  const at = place(id);
  state[at.column].splice(at.index, 1);
  state[column].splice(index, 0, at.item);
});
const idOf = (el) => el.closest("[data-id]").dataset.id;
on("change", "[data-move]", (el) => move(idOf(el), el.value));
on("click", "[data-remove]", (el) => change(() => {
  const at = place(idOf(el));
  state[at.column].splice(at.index, 1);
}));
on("click", "[data-edit]", (el) => {
  const { item } = place(idOf(el));
  dialog(item.title, html`<form id="note" class="stack" data-for="${item.id}"><label class="field"><span>Note</span><textarea name="note" maxlength="500" placeholder="Deadline, fee, who to ask">${item.note}</textarea></label><button class="btn ink" type="submit">Save note</button></form>`);
});
onSubmit("#note", async ({ note }, form) => {
  form.closest("dialog").close();
  await change(() => {
    place(form.dataset.for).item.note = note;
  });
});

$("#add").addEventListener("click", () => dialog("Add a card", html`<div class="stack"><form id="find-world" class="stack"><label class="field"><span>Search any university in the world</span><input name="q" type="search" minlength="2" required /></label><button class="btn ink" type="submit">Search</button></form><ul class="list" id="world"></ul>
  <form id="own" class="stack"><label class="field"><span>Or write your own</span><input name="title" maxlength="200" required /></label><button class="btn line" type="submit">Add this card</button></form></div>`));
const insert = async (item) => {
  if (!(await shortlist.add(item))) return toast("Already on your shortlist");
  state = await shortlist.load();
  show();
  return toast("Added to Researching");
};
let world = [];
onSubmit("#find-world", async ({ q }) => {
  const text = encodeURIComponent(q);
  const [ours, other] = await Promise.all([api(`/api/universities?limit=5&search=${text}`), api(`/api/universities/global-search?q=${text}`).catch(() => ({ universities: [] }))]);
  const names = new Set(ours.universities.map((u) => u.name.toLowerCase()));
  world = [...ours.universities, ...other.universities.filter((u) => !names.has(u.name.toLowerCase()))].slice(0, 15);
  draw($("#world"), world.length ? html`${world.map((u, i) => html`<li><div><h3>${u.name}</h3><p>${u.country_name}</p></div><button class="btn line small" type="button" data-world="${i}">Add</button></li>`)}` : html`<li>No university found. Write your own card below.</li>`);
});
on("click", "[data-world]", (el) => run(el, async () => {
  const u = world[el.dataset.world];
  await insert({ id: u.id, title: u.name, note: u.country_name, slug: u.slug || "", website: u.website || "", is_global: Boolean(u.is_global) });
}));
onSubmit("#own", async ({ title }, form) => {
  await insert({ id: `own-${Date.now()}`, title });
  form.closest("dialog").close();
});

shortlist.load().then((loaded) => {
  state = loaded;
  show();
  together().catch((err) => failed($("#together"), err));
}, (err) => failed($("#board"), err));
