/** The homepage: a drawn cairn that turns as you scroll, and counts read from the live catalogue. */
import { $, $$, count, still } from "./core.js";
import { cairnIn } from "./cairn.js";

const root = getComputedStyle(document.documentElement), colour = (name) => root.getPropertyValue(name).trim();
const canvas = $("#cairn");
const paint = cairnIn(canvas, { ink: colour("--ink"), paper: colour("--bg"), accent: colour("--accent") });
if (!paint) canvas.hidden = true;

// Where the camera stands at each part of the page, and which stone is lit (-1 for all).
const VIEWS = [
  { around: 0.6, up: 0.11, away: 10.4, aim: 1.62, apart: 0, lit: -1 },
  { around: 1.0, up: 0.78, away: 13.5, aim: 0.7, apart: 0, lit: -1 },
  { around: 1.5, up: 0.12, away: 8.2, aim: 2.05, apart: 0.24, lit: 2 },
  { around: 2.15, up: 0.2, away: 9.6, aim: 2.3, apart: 0.24, lit: 1 },
  { around: 3.5, up: 0.3, away: 15, aim: 1.3, apart: 0, lit: -1 },
];
const parts = [...$$(".step"), $(".last")];
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const glowOf = (lit, i) => (lit < 0 || lit === i ? 1 : 0.34);
/** How far down the parts the page is: 0 at the hero, 1 when the second part is centred. */
function place() {
  const centres = parts.map((el) => el.offsetTop + el.offsetHeight / 2 - innerHeight / 2);
  const i = Math.max(0, centres.findLastIndex((y) => y <= scrollY));
  return i >= parts.length - 1 ? parts.length - 1 : i + Math.min(1, Math.max(0, (scrollY - centres[i]) / (centres[i + 1] - centres[i])));
}

const began = performance.now(), pointer = { x: 0, y: 0, atX: 0, atY: 0 };
let at = place(), last = began;
function frame(now) {
  const dt = Math.min(60, now - last), age = still ? 1e6 : now - began;
  last = now;
  at = still ? Math.round(place()) : mix(at, place(), 1 - Math.exp(-dt / 140));
  pointer.x = mix(pointer.x, pointer.atX, 0.05);
  pointer.y = mix(pointer.y, pointer.atY, 0.05);
  const i = Math.min(VIEWS.length - 2, Math.floor(at)), t = ease(at - i), a = VIEWS[i], b = VIEWS[i + 1];
  const v = (key) => mix(a[key], b[key], t);
  const narrow = innerWidth <= 800, time = still ? 0 : now;
  paint({
    around: v("around") + time * 0.00003 + pointer.x * 0.12,
    up: Math.max(0.05, v("up") + pointer.y * 0.05),
    away: v("away") * (narrow ? 1.95 : Math.max(1, 1.5 / (innerWidth / innerHeight))),
    aim: v("aim"),
    shift: narrow ? [0.06, -0.47] : [0.42, -0.04],
    sun: v("around") - 1.5 + Math.sin(time * 0.00025) * 0.45 + pointer.x * 0.6,
    apart: v("apart"),
    // On arrival the stones come down one after another and the way is drawn past them.
    drop: [0, 1, 2, 3, 4].map((n) => 5 * (1 - Math.min(1, Math.max(0, (age - 150 - n * 150) / 1100))) ** 4),
    glow: [0, 1, 2, 3, 4].map((n) => mix(glowOf(a.lit, n), glowOf(b.lit, n), t)),
    way: mix(-16, 18, ease(Math.min(1, Math.max(0, (age - 500) / 2600)))),
  });
}
if (paint) {
  const cover = $(".numbers");
  const hidden = () => {
    const box = cover.getBoundingClientRect();
    return box.top <= 0 && box.bottom >= innerHeight;
  };
  if (still) {
    frame(began);
    for (const type of ["scroll", "resize"]) addEventListener(type, () => requestAnimationFrame(frame), { passive: true });
  } else {
    const loop = (now) => {
      if (!hidden()) frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if (matchMedia("(pointer: fine)").matches) addEventListener("pointermove", (e) => Object.assign(pointer, { atX: e.clientX / innerWidth - 0.5, atY: e.clientY / innerHeight - 0.5 }), { passive: true });
  }
}

// The page already shows the numbers. They count up once, when first seen.
const whole = (n) => Math.round(n).toLocaleString("en-US");
const figures = $$("[data-count]");
const totals = new Map(figures.map((el) => [el, Number(el.textContent.replace(/,/g, ""))]));
const seen = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    seen.unobserve(target);
    count(target, totals.get(target), whole);
  }
}, { threshold: 0.4 });
for (const el of figures) seen.observe(el);

fetch("/api/status")
  .then((r) => r.json())
  .then(({ data, features }) => {
    $("#google").hidden = !features.google;
    for (const el of figures) {
      const n = data[el.dataset.count];
      if (!(n > 0) || n === totals.get(el)) continue;
      totals.set(el, n);
      el.textContent = whole(n);
    }
  })
  .catch(() => {});
