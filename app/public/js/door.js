import { $, $$, draw, drawing, html, keepsHere, onSubmit, post, query, run, status, still } from "./core.js";
import { stone } from "./stones.js";

const page = document.body.dataset.page;
// Only a path on this site may follow a sign-in.
const next = /^\/(?![/\\])/.test(query("next")) ? query("next") : "";
const say = (text) => {
  $("#notice").textContent = text;
  $("#notice").hidden = false;
};

// Each page of the way in adds a stone.
const STONES = [[330, 96, "#39475a", "#6f8098"], [250, 82, "#aeb7c4", "#e4e8ee"], [180, 68, "#e8482b", "#ff8d72"]];
let y = 742;
const shown = STONES.slice(0, { login: 3, "reset-password": 2, register: 1 }[page]).map(([w, h, f, l], i) => {
  const s = `<g class="stone">${stone(360 + [0, 9, -7][i], y, w, h, f, l)}</g>`;
  y -= h - 3;
  return s;
});
draw($("#art"), html`${drawing(`<circle cx="360" cy="330" r="190" fill="#fff3c4"/><path fill="#f6b93b" d="M0 900V560c90-50 150-110 240-90s110 80 210 60 150-90 270-60v430z"/><path fill="#c9803a" d="M0 900V680c110-20 180-80 300-60s150 60 240 50 120-30 180-40v270z"/><path fill="#1b2430" d="M0 900V760c160-24 240-32 380-32s230 14 340 30v142z"/>${shown.join("")}`)}`);
if (!still) {
  $$("#art .stone").forEach((el, i) =>
    el.animate(
      [{ transform: "translateY(-700px) rotate(-7deg)", easing: "cubic-bezier(.5,0,.9,.5)" }, { transform: "scale(1.05,.86)", offset: 0.6 }, { transform: "translateY(-13px) rotate(1.5deg)", offset: 0.78 }, { transform: "none" }],
      { duration: 780, delay: 150 + i * 240, fill: "backwards" },
    ),
  );
}

status().then(({ features, problem }) => {
  if (problem) say(`For the site's owner: the account database is not connected. ${problem}`);
  if ($("#google")) $("#google").hidden = !features.google;
  if ($("#magic")) $("#magic").hidden = !features.email;
  if ($("#forgot")) $("#forgot").hidden = !features.email;
  if ($("#others")) $("#others").hidden = !(features.google || (features.email && $("#magic")));
  if (page === "reset-password" && !features.email && !query("token")) {
    $("#ask").hidden = true;
    say("This site cannot send email yet, so passwords cannot be reset here.");
  }
});

if (next && $("#other")) $("#other").href += `?next=${encodeURIComponent(next)}`;
const problems = {
  link_expired: "That link has expired or was already used. Sign in, or ask for a new one.",
  google_failed: "Google sign-in did not finish. Please try again.",
  google_not_configured: "Google sign-in is not set up on this site.",
};
if (problems[query("error")]) say(problems[query("error")]);
else if (page === "register" && keepsHere) say("This is a demo. Your account will live in this browser only.");
else if (page === "login" && next) say("Sign in to open that page.");

onSubmit("#login", async (values) => {
  const { user } = await post("/auth/login", values).catch((err) => {
    // A 401 here means a wrong password, not an ended session.
    err.status = 0;
    throw err;
  });
  location.href = next || (user.onboarding_done ? "/dashboard" : "/onboarding");
});
onSubmit("#register", async (values) => {
  await post("/auth/register", values);
  location.href = next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding";
});
$("#magic")?.addEventListener("click", (e) => {
  const email = $("#login [name=email]");
  if (email.reportValidity()) run(e.target, async () => say((await post("/auth/magic-link", { email: email.value })).message));
});

if (page === "reset-password" && query("token")) {
  $("#ask").hidden = true;
  $("#choose").hidden = false;
}
onSubmit("#request", async (values) => {
  const reply = await post("/auth/password-reset-request", values);
  say(reply.message || "If that email has an account, a link is on its way.");
});
onSubmit("#reset", async (values) => {
  await post("/auth/password-reset", { token: query("token"), ...values });
  $("#choose").hidden = true;
  say("Password saved. Sign in with it now.");
});
