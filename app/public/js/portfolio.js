import { $, api, day, draw, empty, failed, html, onSubmit, post, toast, webLink } from "./core.js";

const card = (p) => html`<article style="margin-bottom:40px"><div class="title"><h2><a href="${webLink(p.url)}" target="_blank" rel="noreferrer">${p.url.replace(/^https?:\/\/|\/$/g, "")}</a></h2><strong class="big-number">${p.overall_score}<small> of 10</small></strong></div><p>${p.ai_summary}</p><p class="quiet" style="margin:6px 0 14px">Content ${p.content_score} of 10, technical ${p.technical_score} of 10. Reviewed ${day(p.crawled_at)}.</p>${p.tech_stack_found.length ? html`<p class="tags">${p.tech_stack_found.map((t) => html`<span class="tag">${t}</span>`)}</p>` : ""}<ul class="list" style="margin-top:14px">${p.improvement_tips.map((t) => html`<li><div><h3>${t.action}</h3><p>${t.detail}</p></div></li>`)}</ul></article>`;

async function load() {
  const { portfolios, checklist, canRead } = await api("/api/portfolios");
  draw($("#checklist"), html`${checklist.map((c) => html`<li><div><h3>${c.action}</h3><p>${c.detail}</p></div></li>`)}`);
  if (!canRead) {
    $("#note").textContent = "Automatic reviews are not set up on this site. Use the checklist instead.";
    $("#note").hidden = false;
    $("#check").hidden = true;
  }
  draw($("#list"), portfolios.length ? html`${portfolios.map(card)}` : canRead ? empty("No reviews yet", "Enter your address to get the first one.") : html``);
}
onSubmit("#check", async (values) => {
  await post("/api/portfolios", values);
  toast("Your review is ready");
  await load();
});
load().catch((err) => failed($("#list"), err));
