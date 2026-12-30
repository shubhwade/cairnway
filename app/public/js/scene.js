/**
 * The landscape behind each page's heading. The light follows the visitor's
 * own clock. In the setup, a marker moves along the trail with each step.
 * Decoration only: hidden from screen readers and still when motion is off.
 */
import { $, draw, drawing, html, still } from "./core.js";

const SKIES = {
  dawn: { top: "#ffc9a3", low: "#ffe9b0", sun: "#fff6da", far: "#f0a878", mid: "#cf7f5c", ink: "#1b2430", soft: "#3f3a3a" },
  day: { top: "#ffd23f", low: "#ffe795", sun: "#fff3c4", far: "#f6b93b", mid: "#d08d45", ink: "#1b2430", soft: "#3d4450" },
  dusk: { top: "#f79a6b", low: "#ffd98a", sun: "#fff0c2", far: "#e07a4d", mid: "#a4544a", ink: "#1b2430", soft: "#37303a" },
  night: { top: "#1b2740", low: "#3c4f70", sun: "#f7f3e6", far: "#31425f", mid: "#23314a", ink: "#ffffff", soft: "#d5dbe8" },
};
export const skyAt = (hour) => (hour < 5 || hour >= 20 ? "night" : hour < 8 ? "dawn" : hour < 17 ? "day" : "dusk");

const INK = "#1b2430", RED = "#e8482b";

const hill = (w, h, base, high, wave, shift) => {
  const y = (x) => h - base - high * (Math.sin(x / wave + shift) * 0.6 + Math.sin(x / (wave * 0.47) + shift * 2.3) * 0.4);
  const line = Array.from({ length: Math.ceil(w / 24) + 1 }, (_, i) => `L${i * 24} ${y(i * 24).toFixed(1)}`).join("");
  return { y, path: `M0 ${h}${line}V${h}z` };
};
// A surveyor's marker that shows how far along you are.
const MARKER = `<path d="M0 0V-34" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path fill="${RED}" d="M1-34h20l-6 6 6 6H1z"/>`;

const main = $("#main");
const head = main && $(":scope > .head", main);
const page = document.body.dataset.page;
let sky, trail, goal = 1, walking;

function paint() {
  const w = sky.clientWidth, h = sky.clientHeight;
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  const name = skyAt(hour);
  const s = SKIES[name];
  for (const [key, value] of [["--head", s.ink], ["--head-soft", s.soft], ["--sky", s.top]]) main.style.setProperty(key, value);
  const across = name === "night" ? 0.86 : 0.12 + 0.8 * Math.min(1, Math.max(0, (hour - 5) / 15));
  const wide = w > 760;
  const far = hill(w, h, 56, wide ? 30 : 18, 150, 1.4), mid = hill(w, h, 34, wide ? 22 : 13, 110, 3.1), near = hill(w, h, 15, 9, 170, 0.6);
  trail = near;
  const spot = wide ? Math.min(w * 0.74, 980) : w - 74;
  const stars = name === "night" ? Array.from({ length: Math.round(w / 34) }, (_, i) => `<circle class="star" style="--i:${i % 7}" cx="${(i * 197) % w}" cy="${(i * 53) % (h * 0.6)}" r="${1 + (i % 3) * 0.5}" fill="#fff"/>`).join("") : "";
  draw(sky, html`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${drawing(`
    <defs><linearGradient id="light" x2="0" y2="1"><stop stop-color="${s.top}"/><stop offset="1" stop-color="${s.low}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#light)"/>${stars}
    <g class="deep" style="--d:-6px" opacity="${name === "night" && !wide ? 0.16 : 1}"><circle cx="${w * across}" cy="${h * (name === "day" ? 0.34 : 0.46)}" r="${wide ? 52 : 34}" fill="${s.sun}"/>${name === "night" ? `<circle cx="${w * across + 20}" cy="${h * 0.46 - 12}" r="44" fill="${s.top}"/>` : ""}</g>
    <g class="deep" style="--d:-12px"><path transform="translate(-20) scale(${1 + 40 / w} 1)" fill="${s.far}" d="${far.path}"/></g>
    <g class="deep" style="--d:-22px"><path transform="translate(-30) scale(${1 + 60 / w} 1)" fill="${s.mid}" d="${mid.path}"/></g>
    <path fill="#fff" d="${near.path}"/>
    <path class="track" d="M${Array.from({ length: Math.ceil(w / 24) + 1 }, (_, i) => `${i * 24} ${(near.y(i * 24) + 7).toFixed(1)}`).join("L")}" fill="none" stroke="${INK}" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 11"/>
    <g id="walker">${page === "onboarding" ? MARKER : ""}</g>`)}</svg>`);
  sky.dataset.reach = spot - (wide ? 110 : 62);
  walkTo(goal, false);
}

/** Sends the marker part of the way along the trail, from 0 to 1. */
export function walkTo(share, animate = true) {
  if (!sky) return;
  const walker = $("#walker", sky), reach = Number(sky.dataset.reach), start = 26;
  const at = (x) => `translate(${x.toFixed(1)}px, ${(trail.y(x) + 6).toFixed(1)}px)`;
  const from = animate ? start + (reach - start) * goal : start;
  const to = start + (reach - start) * share;
  goal = share;
  walking?.cancel();
  walker.style.transform = at(to);
  if (still || Math.abs(to - from) < 2) return;
  const steps = 30;
  walking = walker.animate(Array.from({ length: steps + 1 }, (_, i) => ({ transform: at(from + ((to - from) * i) / steps) })), { duration: Math.min(9000, 900 + Math.abs(to - from) * 11), easing: "cubic-bezier(.3,0,.5,1)" });
}

// The dashboard has its own landscape, with the cairn in it.
if (head && page !== "dashboard") {
  sky = document.createElement("div");
  sky.className = "sky";
  sky.setAttribute("aria-hidden", "true");
  main.classList.add("scenic");
  main.prepend(sky);
  let last = "";
  const fit = () => {
    const height = Math.round(head.offsetTop + head.offsetHeight);
    const size = `${sky.clientWidth}x${height}`;
    if (size === last) return;
    last = size;
    sky.style.height = `${height}px`;
    paint();
  };
  // The heading also moves when a notice appears above it, which changes the page's height.
  const watch = new ResizeObserver(fit);
  watch.observe(head);
  watch.observe(main);
  watch.observe($("#banner"));
  addEventListener("resize", fit);
  fit();
}

// Near things move more than far ones as the pointer crosses the page.
if (!still && matchMedia("(hover:hover)").matches) {
  let waiting = false;
  addEventListener("pointermove", (e) => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      document.documentElement.style.setProperty("--px", (e.clientX / innerWidth - 0.5).toFixed(3));
    });
  }, { passive: true });
}
