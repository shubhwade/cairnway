import { $, ago, api, draw, empty, failed, html, post, run } from "./core.js";

async function load() {
  const { notifications, unread } = await api("/api/notifications");
  $("#read").disabled = !unread;
  draw($("#list"), notifications.length ? html`${notifications.map((n) => html`<li><div><h3>${/^\/(?![/\\])/.test(n.action_url || "") ? html`<a href="${n.action_url}">${n.title}</a>` : n.title}</h3><p>${n.body}</p></div><div class="side-note">${n.is_read ? "" : html`<span class="tag Moderate">New</span>`}<small>${ago(n.created_at)}</small></div></li>`)}` : empty("Nothing new", "We tell you here when a review or estimate is ready."));
}
$("#read").addEventListener("click", (e) => run(e.target, async () => {
  await post("/api/notifications/mark-all-read");
  $("#unread")?.setAttribute("hidden", "");
  await load();
}).then(() => {
  $("#read").disabled = true;
}));
load().catch((err) => failed($("#list"), err));
