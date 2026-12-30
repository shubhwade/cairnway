/** The homepage: a globe that turns as you scroll, and counts read from the live catalogue. */
import { $, $$, count, still } from "./core.js";
import { globeIn } from "./globe.js";

const NAMES = [["australia", "Australia"], ["canada", "Canada"], ["uk", "UK"], ["usa", "USA"], ["germany", "Germany"], ["japan", "Japan"], ["singapore", "Singapore"], ["sweden", "Sweden"], ["newzealand", "New Zealand"], ["dubai", "UAE"], ["france", ""], ["ireland", ""], ["netherlands", ""]]
  .map(([code, name]) => ({ code, name }));
// Where the globe faces at each part of the story: longitude, latitude and scale.
const VIEWS = [[74, 14, 1], [22, 34, 0.92], [-62, 34, 1.04], [66, 22, 0.9]];

const story = $("#story"), canvasBox = $("#globe");
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const world = globeIn(canvasBox, { names: NAMES, codes: NAMES.map((n) => n.code), colours: { sea: css("--sea"), land: css("--shore"), route: css("--route") } });
const canvas = $("canvas", canvasBox);
const ease = (t) => t * t * (3 - 2 * t);
function follow() {
  const at = Math.min(VIEWS.length - 1, Math.max(0, -story.getBoundingClientRect().top / innerHeight));
  const i = Math.min(VIEWS.length - 2, Math.floor(at)), t = still ? Math.round(at - i) : ease(at - i);
  const [lon, lat, scale] = VIEWS[i].map((v, k) => v + (VIEWS[i + 1][k] - v) * t);
  world.face(lon, lat);
  canvas.style.transform = `scale(${scale.toFixed(3)})`;
}
addEventListener("scroll", follow, { passive: true });
addEventListener("resize", follow);
follow();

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
