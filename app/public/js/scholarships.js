import { $, $$, api, countries, countryName, draw, empty, failed, html, loading, me, on, post, query, run, toast, webLink } from "./core.js";

let view = ["matched", "saved"].includes(query("view")) ? query("view") : "all";
let list = [];
const form = $("#filters");

const row = (s) => html`<li><div><h3><a href="${webLink(s.application_url)}" target="_blank" rel="noreferrer">${s.name}</a></h3>
  <p>${s.provider}${s.target_countries ? `, for ${s.target_countries.split(",").map((c) => countryName(list, c)).join(", ")}` : ""}${s.target_degrees ? `, ${s.target_degrees.split(",").join(", ")}` : ""}</p>${s.open_to && !s.reasons ? html`<p class="tags"><span class="tag Moderate">${s.open_to}</span></p>` : ""}${s.reasons ? html`<p class="tags">${s.reasons.map((r) => html`<span class="tag ${r === s.open_to ? "Moderate" : ""}">${r}</span>`)}</p>` : ""}</div>
  <div class="acts"><button class="btn line small" type="button" data-save="${s.id}" aria-pressed="${s.saved}">${s.saved ? "Saved" : "Save"}</button><a class="btn line small" href="${webLink(s.application_url)}" target="_blank" rel="noreferrer">Provider's page</a></div></li>`;

async function show() {
  for (const tab of $$("[data-view]")) tab.setAttribute("aria-selected", tab.dataset.view === view);
  form.hidden = view === "matched";
  if (view !== "all" && !(await me())) {
    $("#count").textContent = "";
    return draw($("#list"), empty("Sign in first", "Matches and saved awards belong to your account.", ["Sign in", `/login?next=${encodeURIComponent(`/scholarships?view=${view}`)}`]));
  }
  loading($("#list"), 4);
  if (view === "matched") {
    const { matched } = await api("/api/scholarships/matched");
    $("#count").textContent = `${matched.length} fit the countries and degree in your profile`;
    return draw($("#list"), matched.length ? html`${matched.map(row)}` : empty("No matches", "Check your target countries and degree.", ["Edit profile", "/profile#targets"]));
  }
  const params = new URLSearchParams([...new FormData(form)].filter(([, v]) => v));
  params.set("limit", "50");
  if (view === "saved") params.set("saved", "1");
  const { scholarships, total } = await api(`/api/scholarships?${params}`);
  $("#count").textContent = `${total} award${total === 1 ? "" : "s"}`;
  return draw($("#list"), scholarships.length ? html`${scholarships.map(row)}` : empty(view === "saved" ? "Nothing saved" : "Nothing matches", view === "saved" ? "Save an award to keep it here." : "Try fewer filters."));
}
const refresh = () => show().catch((err) => failed($("#list"), err));
on("click", "[data-view]", (el) => {
  view = el.dataset.view;
  history.replaceState(null, "", `?view=${view}`);
  refresh();
});
on("click", "[data-save]", (el) => run(el, async () => {
  const { saved } = await post(`/api/scholarships/${el.dataset.save}/save`);
  el.setAttribute("aria-pressed", saved);
  el.textContent = saved ? "Saved" : "Save";
  toast(saved ? "Saved" : "Removed from saved");
}));
/** How many awards name each country, for each degree. A square sets the filters. */
async function coverage() {
  const { scholarships } = await api("/api/scholarships?limit=50");
  const degrees = ["MS", "MEng", "MBA", "MA", "PhD"], names = (text) => text.split(",").filter(Boolean);
  const rows = list.map((c) => ({ c, counts: degrees.map((d) => scholarships.filter((s) => names(s.target_countries).includes(c.code) && (!s.target_degrees || names(s.target_degrees).includes(d))).length) }));
  rows.sort((a, b) => Math.max(...b.counts) - Math.max(...a.counts));
  const top = Math.max(...rows.flatMap((r) => r.counts), 1), open = scholarships.filter((s) => !s.target_countries).length;
  draw($("#cover"), html`<p class="quiet" style="margin-bottom:12px">Awards that name the country and either name the degree or do not limit it. ${open} more name no country. Choose a square to list its awards.</p><table class="heat"><thead><tr><td></td>${degrees.map((d) => html`<th scope="col">${d}</th>`)}</tr></thead><tbody>${rows.map((r) => html`<tr><th scope="row">${r.c.name}</th>${r.counts.map((n, i) => html`<td>${n ? html`<button type="button" data-country="${r.c.code}" data-degree="${degrees[i]}" style="--n:${(n / top) * 100}"><b>${n}</b></button>` : html`<span>0</span>`}</td>`)}</tr>`)}</tbody></table>`);
}
on("click", "[data-degree]", (el) => {
  form.elements.country.value = el.dataset.country;
  form.elements.degree.value = el.dataset.degree;
  view = "all";
  refresh();
  $("#count").scrollIntoView({ block: "center" });
});
let timer;
form.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(refresh, 250);
});
form.addEventListener("submit", (e) => e.preventDefault());
countries().catch(() => []).then((found) => {
  list = found;
  $("[name=country]").insertAdjacentHTML("beforeend", String(html`${list.map((c) => html`<option value="${c.code}">${c.name}</option>`)}`));
  $("[name=search]").value = query("search");
  coverage().catch(() => ($(".cover").hidden = true));
  refresh();
});
