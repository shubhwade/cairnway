import { $, keepsHere, onSubmit, post, query, run, status, still } from "./core.js";
import { cairnIn, rgb } from "./cairn.js";

const page = document.body.dataset.page;
// Only a path on this site may follow a sign-in.
const next = /^\/(?![/\\])/.test(query("next")) ? query("next") : "";
const say = (text) => {
  $("#notice").textContent = text;
  $("#notice").hidden = false;
};

// The same cairn as the homepage. Each page of the way in adds to it: signing up starts it, signing in finds it whole.
const canvas = $("#art"), paint = cairnIn(canvas);
if (paint) {
  const style = getComputedStyle(document.documentElement), colour = (name) => rgb(style.getPropertyValue(name).trim());
  const placed = { register: 3, "reset-password": 4 }[page] || 5, began = performance.now();
  const tones = { paper: colour("--ground"), line: colour("--on-ground"), ink: colour("--deep"), accent: colour("--way") };
  const frame = (now) => {
    const age = still ? 1e6 : now - began, time = still ? 0 : now, low = canvas.clientHeight < 300;
    paint({
      ...tones, around: 0.6 + time * 0.00003, up: 0.12, away: low ? 9 : 13 * Math.max(1, (0.62 * canvas.clientHeight) / canvas.clientWidth), aim: 1.5, shift: [0, low ? 0 : -0.04],
      sun: -0.9 + Math.sin(time * 0.00025) * 0.45, apart: 0, glow: [1, 1, 1, 1, 1],
      drop: [0, 1, 2, 3, 4].map((n) => (n >= placed ? 30 : 5 * (1 - Math.min(1, Math.max(0, (age - 150 - n * 150) / 1100))) ** 4)),
      way: Math.min(18, -16 + Math.max(0, age - 400) / 70),
    });
    if (!still) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  if (still) addEventListener("resize", () => requestAnimationFrame(frame));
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
