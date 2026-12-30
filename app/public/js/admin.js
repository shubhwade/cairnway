import { $, api, day, draw, failed, html, number, post, run, toast } from "./core.js";

const load = async () => {
  const { counts } = await api("/api/admin/stats");
  draw($("#stats"), html`<dl class="facts">${Object.entries(counts).map(([name, n]) => html`<div><dt>${name}</dt><dd>${number(n)}</dd></div>`)}</dl>`);
};
$("#reference").addEventListener("click", (e) => run(e.target, async () => {
  const { courses } = await post("/api/admin/sync/reference");
  toast(`Loaded ${number(courses)} courses`);
  await load();
}));
$("#forex").addEventListener("click", (e) => run(e.target, async () => {
  const { date } = await post("/api/admin/sync/forex");
  toast(`Rates of ${day(date)} are in use`);
}));
load().catch((err) => failed($("#stats"), err));
