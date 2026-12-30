import { html, webLink } from "./text.js";

export * from "./text.js";
export const $ = (selector, el = document) => el.querySelector(selector);
export const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
export const query = (name) => new URLSearchParams(location.search).get(name) || "";
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from the number an element last showed to a new one. */
export function count(el, to, format = Math.round) {
  const from = el.shown ?? 0;
  el.shown = to;
  cancelAnimationFrame(el.counting);
  if (still || document.hidden) {
    el.textContent = format(to);
    return;
  }
  const began = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, now - began) / 600);
    el.textContent = format(t === 1 ? to : from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) el.counting = requestAnimationFrame(step);
  };
  el.counting = requestAnimationFrame(step);
}

/** Replaces what is inside an element. Only accepts html`` results, so nothing unescaped gets in. */
export function draw(el, content) {
  if (typeof content === "string") throw new TypeError("draw() needs an html`` template");
  el.innerHTML = Array.isArray(content) ? content.map(String).join("") : String(content);
  el.removeAttribute("aria-busy");
  return el;
}
export const loading = (el, lines = 3) => {
  draw(el, html`${Array.from({ length: lines }, () => html`<div class="ghost"></div>`)}`);
  el.setAttribute("aria-busy", "true");
};

// Without a database the server keeps nothing, so this browser holds an
// encrypted copy of the account and sends it with each request. See app/lib/carry.js.
const KEEP = "cairnway-account";
export const keepsHere = document.documentElement.dataset.accounts === "browser";
const waitTurn = (method, work) =>
  // Reads may overlap. A change waits for everything else, in every tab, so no copy is lost.
  navigator.locks ? navigator.locks.request(KEEP, { mode: method === "GET" ? "shared" : "exclusive" }, work) : work();

export function api(path, { method = "GET", body } = {}) {
  if (!keepsHere || path === "/api/status") return send(path, { method, body });
  return waitTurn(method, async () => {
    const carry = localStorage.getItem(KEEP) || "";
    let data;
    try {
      if (body instanceof FormData) {
        body.set("carry", carry);
        data = await send(path, { method, body });
      } else data = await send("/api/carry", { method: "POST", body: { method, path, body, carry } });
    } catch (err) {
      if (err.data?.carry === "") localStorage.removeItem(KEEP);
      if (err.data?.reply?.error) err.message = err.data.reply.error;
      err.data = err.data?.reply;
      throw err;
    }
    if (data.carry) localStorage.setItem(KEEP, data.carry);
    else if (data.carry === "") localStorage.removeItem(KEEP);
    return data.reply;
  });
}

async function send(path, { method, body }) {
  const form = body instanceof FormData;
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: body && !form ? { "Content-Type": "application/json" } : {},
      body: body && !form ? JSON.stringify(body) : body,
      signal: AbortSignal.timeout(70000),
    });
  } catch (err) {
    throw new Error(err.name === "TimeoutError" ? "That took too long. Please try again." : "You seem to be offline. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;
  const error = new Error(data.error || "Something went wrong. Please try again.");
  error.status = response.status;
  error.data = data;
  throw error;
}
export const post = (path, body = {}) => api(path, { method: "POST", body });

const signInUrl = () => `/login?next=${encodeURIComponent(location.pathname + location.search)}`;

export function toast(message, kind = "good") {
  let holder = $("#toasts");
  if (!holder) {
    holder = document.createElement("div");
    holder.id = "toasts";
    holder.setAttribute("role", "status");
    document.body.append(holder);
  }
  // An open dialog hides everything outside it, so the message goes inside.
  ($("dialog[open]") || document.body).append(holder);
  const note = document.createElement("p");
  note.className = kind;
  note.textContent = message;
  holder.append(note);
  setTimeout(() => note.remove(), kind === "bad" ? 7000 : 3500);
}

/** Runs a click or submit, stops double presses and reports any failure. */
export async function run(button, work) {
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    await work();
  } catch (err) {
    if (err.status === 401) {
      location.href = signInUrl();
      return;
    }
    toast(err.message, "bad");
  } finally {
    if (button) button.disabled = false;
  }
}

/** Listens for an event on anything matching the selector, now or later. */
export const on = (type, selector, handler, root = document) =>
  root.addEventListener(type, (event) => {
    const el = event.target.closest?.(selector);
    if (el && root.contains(el)) handler(el, event);
  });
export const onSubmit = (selector, work) =>
  on("submit", selector, (form, event) => {
    event.preventDefault();
    run(event.submitter || $("button[type=submit], button:not([type])", form), () => work(Object.fromEntries(new FormData(form)), form));
  });

export function dialog(title, content) {
  const box = document.createElement("dialog");
  draw(box, html`<div class="sheet"><header><h2>${title}</h2><button class="close" type="button" data-close aria-label="Close"></button></header><div>${content}</div></div>`);
  box.addEventListener("click", (e) => (e.target === box || e.target.closest("[data-close]")) && box.close());
  box.addEventListener("close", () => {
    const messages = $("#toasts", box);
    if (messages) document.body.append(messages);
    box.remove();
  });
  document.body.append(box);
  box.showModal();
  return box;
}
export function confirmFirst(title, text, label) {
  return new Promise((resolve) => {
    const box = dialog(title, html`<p>${text}</p><div class="row"><button class="btn red" type="button" data-yes>${label}</button><button class="btn line" type="button" data-close>Keep it</button></div>`);
    $("[data-yes]", box).addEventListener("click", () => {
      resolve(true);
      box.close();
    });
    box.addEventListener("close", () => resolve(false));
  });
}

let countryList;
export const countries = () => (countryList ||= api("/api/countries").then((d) => d.countries));
export const countryName = (list, code) => list.find((c) => c.code === code)?.name || String(code || "").toUpperCase();

/** Says where a figure comes from, or that it is an estimate. */
export function origin(rule) {
  if (!rule) return "";
  const words = { official: "Official source", secondary: "Reported, not official", estimate: "Estimate" }[rule.status];
  const url = webLink(rule.source);
  return url ? html`<a class="origin ${rule.status}" href="${url}" target="_blank" rel="noreferrer">${words}</a>` : html`<span class="origin ${rule.status}">${words}</span>`;
}

export const empty = (title, text, link) =>
  html`<div class="empty"><svg viewBox="0 0 120 40" aria-hidden="true"><path d="M8 36c-6-12 18-24 52-24s58 12 52 24z" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 6" /></svg><h3>${title}</h3><p>${text}</p>${link ? html`<a class="btn ink small" href="${link[1]}">${link[0]}</a>` : ""}</div>`;

export const pager = (page, pages) =>
  pages > 1 &&
  html`<nav class="pager" aria-label="Pages"><button class="btn line small" type="button" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Previous</button><span>Page ${page} of ${pages}</span><button class="btn line small" type="button" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next</button></nav>`;

/** Shows a problem where the content would have been, with a way to retry. */
export function failed(el, err) {
  if (err.status === 401) {
    location.href = signInUrl();
    return;
  }
  draw(el, html`<div class="empty"><h3>This did not load</h3><p>${err.message}</p><button class="btn line small" type="button" data-retry>Try again</button></div>`);
  $("[data-retry]", el).addEventListener("click", () => location.reload());
}

// The shortlist board. The account holds the only copy.
export const COLUMNS = ["Researching", "Applying", "Applied", "Waiting", "Decision"];
export const shortlist = {
  async load() {
    const { kanban_state: state } = await api("/api/shortlist");
    return Object.fromEntries(COLUMNS.map((c) => [c, state?.[c] || []]));
  },
  save: (state) => post("/api/shortlist/save", { state }),
  async add(item, column = "Researching") {
    const state = await this.load();
    if (Object.values(state).flat().some((i) => i.id === String(item.id))) return false;
    state[column].unshift({ note: "", slug: "", website: "", is_global: false, ...item, id: String(item.id) });
    await this.save(state);
    return true;
  },
};
export const addToShortlist = (button, item) =>
  run(button, async () => {
    const added = await shortlist.add(item);
    toast(added ? `${item.title} is on your shortlist` : "Already on your shortlist");
    button.textContent = "On your shortlist";
  });

let meReply;
export const me = () => (meReply ||= api("/auth/me").then((d) => d.user, () => null));

// ---- The frame around every page ----

async function account() {
  const user = await me();
  const spot = $("#me");
  if (!user) {
    draw(spot, html`<a class="btn ink small" href="${signInUrl()}">Sign in</a>`);
    return;
  }
  draw(
    spot,
    html`<a class="bell" href="/notifications" aria-label="Notifications"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5 17h14l-1.6-2.4V10a5.4 5.4 0 0 0-10.8 0v4.6zM10 20h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg><b id="unread" hidden></b></a>
      <details class="menu"><summary>${(user.name || user.email).split(/[ @]/)[0]}</summary><div><p>${user.email}</p><a href="/profile">Profile and account</a>${user.is_admin ? html`<a href="/admin">Administration</a>` : ""}<button type="button" id="logout">Sign out</button></div></details>`,
  );
  $("#logout").addEventListener("click", (e) => run(e.target, async () => {
    await post("/auth/logout");
    location.href = "/login";
  }));
  const { unread } = await api("/api/notifications").catch(() => ({ unread: 0 }));
  if (unread) {
    $("#unread").textContent = unread > 9 ? "9+" : unread;
    $("#unread").hidden = false;
  }
}

async function banner() {
  const { durable, features, problem } = await status();
  const user = await me();
  const spot = $("#banner");
  if (problem) {
    draw(spot, html`<b>For the site's owner:</b> the account database is not connected. ${problem}`);
    spot.hidden = false;
  } else if (!durable) {
    spot.textContent = "This is a demo. Your account and plan are kept in this browser only, so clearing its data removes them.";
    spot.hidden = false;
  } else if (user && !user.email_verified && features.email) {
    draw(spot, html`Confirm your email so you can get back in if you forget your password. <button type="button" id="resend">Send the link again</button>`);
    spot.hidden = false;
    $("#resend").addEventListener("click", (e) => run(e.target, async () => {
      await post("/auth/resend-verification");
      toast("Sent. Check your inbox.");
    }));
  }
}
let statusReply;
export const status = () => (statusReply ||= api("/api/status").catch(() => ({ durable: true, features: {}, data: {} })));

function searchBox() {
  const box = dialog("Search", html`<label class="field"><span>University, course, scholarship or country</span><input id="q" type="search" autocomplete="off" /></label><div class="hits" id="hits" aria-live="polite"></div>`);
  let latest = 0;
  let timer;
  $("#q", box).focus();
  $("#q", box).addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => look(e.target.value.trim()), 200);
  });
  async function look(text) {
    const turn = (latest += 1);
    const hits = $("#hits", box);
    if (text.length < 2) return draw(hits, html``);
    const q = encodeURIComponent(text);
    const [u, c, s, all] = await Promise.all([
      api(`/api/universities?limit=5&search=${q}`).catch(() => ({ universities: [] })),
      api(`/api/courses?limit=5&search=${q}`).catch(() => ({ courses: [] })),
      api(`/api/scholarships?limit=4&search=${q}`).catch(() => ({ scholarships: [] })),
      countries().catch(() => []),
    ]);
    if (turn !== latest) return hits; // a newer search is already running
    const rows = [
      ...all.filter((x) => x.name.toLowerCase().includes(text.toLowerCase())).map((x) => [`/country-detail?code=${x.code}`, x.name, "Country guide"]),
      ...u.universities.map((x) => [`/university-detail?slug=${encodeURIComponent(x.slug)}`, x.name, x.country_name]),
      ...c.courses.map((x) => [`/course-detail?id=${x.id}`, x.name, x.university_name]),
      ...s.scholarships.map((x) => [`/scholarships?search=${encodeURIComponent(x.name)}`, x.name, `Scholarship, ${x.provider}`]),
    ];
    return draw(hits, rows.length ? html`${rows.map(([href, name, kind]) => html`<a href="${href}"><b>${name}</b><span>${kind}</span></a>`)}` : html`<p>Nothing matches "${text}".</p>`);
  }
}

if (document.body.dataset.page && $("#side")) {
  account();
  banner();
  $("#find").addEventListener("click", searchBox);
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (!$("dialog[open]")) searchBox();
    }
    if (e.key === "Escape") menu(false);
  });
  const menu = (open) => {
    document.body.classList.toggle("menu-open", open);
    $("#burger").setAttribute("aria-expanded", String(open));
  };
  $("#burger").addEventListener("click", () => menu(!document.body.classList.contains("menu-open")));
  document.addEventListener("click", (e) => {
    const open = $(".menu[open]");
    if (open && !open.contains(e.target)) open.open = false;
    if (document.body.classList.contains("menu-open") && !e.target.closest("#side, #burger")) menu(false);
  });
}
