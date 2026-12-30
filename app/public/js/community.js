import { $, ago, api, confirmFirst, countries, countryName, dialog, draw, empty, failed, html, me, on, onSubmit, post, run, toast } from "./core.js";

const TOPICS = ["Admit Stories", "Expense Reports", "Loan Reviews", "Visa Tips", "Housing", "General"];
const form = $("#filters");
let list = [];
let posts = [];
let page = 1;

const about = (p) => [p.category, p.country_code && countryName(list, p.country_code), ago(p.created_at)].filter(Boolean).join(", ");
const votes = (p) => html`<div class="acts" data-post="${p.id}"><button class="btn line small" type="button" data-vote="up">Helpful <span>${p.upvotes}</span></button><button class="btn line small" type="button" data-vote="down">Not helpful <span>${p.downvotes}</span></button></div>`;
const row = (p) => html`<li><div><h3><a href="#${p.id}" data-read="${p.id}">${p.title}</a></h3><p>${about(p)}. ${p.comments_count} ${p.comments_count === 1 ? "reply" : "replies"}</p><p style="margin-top:6px">${p.content.length > 180 ? `${p.content.slice(0, 180)}…` : p.content}</p></div>${votes(p)}</li>`;

async function load(next = 1) {
  const params = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
  params.set("page", next);
  const reply = await api(`/api/community?${params}`);
  page = next;
  posts = next === 1 ? reply.posts : [...posts, ...reply.posts];
  draw($("#list"), posts.length ? html`${posts.map(row)}` : empty("No posts here yet", "Share something you wish you had known."));
  $("#more").hidden = reply.posts.length < 20;
}
const refresh = () => load().catch((err) => failed($("#list"), err));
form.addEventListener("input", refresh);
$("#more button").addEventListener("click", (e) => run(e.target, () => load(page + 1)));

async function read(id) {
  const { post: p, comments } = await api(`/api/community/${id}`);
  const user = await me();
  $("dialog[open]")?.close();
  dialog(p.title, html`<p class="quiet">${about(p)}</p><p style="white-space:pre-wrap;margin:14px 0 20px;overflow-wrap:anywhere">${p.content}</p>${votes(p)}
    ${p.mine ? html`<div class="acts" style="margin-top:12px"><button class="btn line small" type="button" data-change="${p.id}">Edit</button><button class="btn line small" type="button" data-remove="${p.id}">Delete</button></div>` : ""}
    <h3 style="margin:30px 0 6px">${comments.length === 1 ? "1 reply" : `${comments.length} replies`}</h3><ul class="list">${comments.map((c) => html`<li><div><p style="color:inherit;white-space:pre-wrap;overflow-wrap:anywhere">${c.content}</p><p class="quiet">${ago(c.created_at)}</p></div></li>`)}</ul>
    ${user ? html`<form id="reply" class="stack" data-id="${p.id}" style="margin-top:18px"><label class="field"><span>Your reply</span><textarea name="content" maxlength="2000" required></textarea></label><button class="btn ink" type="submit">Reply</button></form>` : html`<p style="margin-top:18px"><a href="/login?next=/community">Sign in to reply</a></p>`}`);
}
on("click", "[data-read]", (el, e) => {
  e.preventDefault();
  run(null, () => read(el.dataset.read));
});
on("click", "[data-vote]", (el) => run(el, async () => {
  const box = el.closest("[data-post]");
  const { upvotes, downvotes } = await post(`/api/community/${box.dataset.post}/vote`, { type: el.dataset.vote });
  $("[data-vote=up] span", box).textContent = upvotes;
  $("[data-vote=down] span", box).textContent = downvotes;
}));
const editor = (p) => dialog(p ? "Edit your post" : "Write a post", html`<form id="post" class="stack" data-id="${p?.id || ""}">${p ? "" : html`<div class="fields"><label class="field"><span>Topic</span><select name="category">${TOPICS.map((t) => html`<option>${t}</option>`)}</select></label><label class="field"><span>Country</span><select name="country_code"><option value="">Any</option>${list.map((c) => html`<option value="${c.code}">${c.name}</option>`)}</select></label></div>`}<label class="field"><span>Title</span><input name="title" maxlength="160" value="${p?.title || ""}" required /></label><label class="field"><span>Your post</span><textarea name="content" maxlength="8000" rows="8" required>${p?.content || ""}</textarea><small>Posts never show your name. Leave out anything that would identify you or someone else.</small></label><button class="btn ink" type="submit">${p ? "Save" : "Post"}</button></form>`);
$("#write").addEventListener("click", async () => {
  if (await me()) editor();
  else location.href = "/login?next=/community";
});
on("click", "[data-change]", (el) => run(el, async () => {
  const { post: p } = await api(`/api/community/${el.dataset.change}`);
  $("dialog[open]").close();
  editor(p);
}));
on("click", "[data-remove]", async (el) => {
  if (!(await confirmFirst("Delete this post?", "Its replies go too.", "Delete post"))) return;
  run(el, async () => {
    await api(`/api/community/${el.dataset.remove}`, { method: "DELETE" });
    $("dialog[open]")?.close();
    toast("Deleted");
    await load();
  });
});
onSubmit("#post", async (values, el) => {
  const { id } = el.dataset;
  if (id) await api(`/api/community/${id}`, { method: "PUT", body: values });
  else await post("/api/community", { ...values, is_anonymous: true });
  el.closest("dialog").close();
  toast(id ? "Saved" : "Posted");
  await load();
});
onSubmit("#reply", async (values, el) => {
  await post(`/api/community/${el.dataset.id}/comment`, values);
  await read(el.dataset.id);
  await load();
});
countries().catch(() => []).then((found) => {
  list = found;
  $("[name=countryCode]").insertAdjacentHTML("beforeend", String(html`${list.map((c) => html`<option value="${c.code}">${c.name}</option>`)}`));
  refresh();
});
