/**
 * The landscape behind each page's heading. The light follows the visitor's
 * own clock, a hiker walks the trail, and each page has its own landmark.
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

// Landmarks stand on y = 0 in a box about 190 wide and 150 tall.
const INK = "#1b2430", SLATE = "#39475a", MIST = "#c3cad4", CREAM = "#f7f3e6", RED = "#e8482b", SUN = "#ffd23f";
const pole = (x, h, w = 5) => `<path d="M${x} 0V${-h}" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`;
const box = (x, y, w, h, fill, r = 3, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const flag = (x, y) => `<path class="flag" fill="${RED}" d="M${x} ${y}c12-7 20 6 34-2v20c-14 8-22-5-34 2z"/>`;
const campus = `${box(-84, -52, 168, 52, CREAM)}${box(-30, -78, 60, 78, "#fff")}<path fill="${SLATE}" d="M-40-78 0-106l40 28z"/>${pole(0, 136, 4)}${flag(2, -136)}${[-70, -48, 38, 60].map((x) => box(x, -38, 11, 24, SLATE, 5)).join("")}${box(-9, -30, 18, 30, INK, 9)}${[-22, 16].map((x) => `<rect class="blink" x="${x}" y="-62" width="7" height="14" rx="3" fill="${SUN}"/>`).join("")}`;
const book = `<g transform="translate(0 -6)"><path fill="${INK}" d="M-86 0v-64q44-16 86 6 42-22 86-6V0q-44-14-86 6-42-20-86-6z"/><path fill="#fff" d="M-78-8v-52q40-12 76 6v50q-36-16-76-4zM78-8v-52q-40-12-76 6v50q36-16 76-4z"/><path class="leaf" fill="${CREAM}" d="M0-4v-50q36-18 76-6v52q-40-12-76 4z"/></g>`;
const LANDMARKS = {
  universities: campus,
  "university-detail": campus,
  courses: book,
  "course-detail": book,
  earning: `${box(-52, -66, 84, 58, CREAM, 10)}<path d="M32-54h14a14 14 0 0 1 0 30H32" fill="none" stroke="${CREAM}" stroke-width="9"/>${box(-70, -9, 122, 9, INK, 5)}${[-32, -10, 12].map((x) => `<path class="steam" d="M${x}-76q-9-12 0-22t0-22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`).join("")}`,
  resume: `${box(-46, -128, 92, 122, "#fff", 6)}${box(-34, -112, 40, 9, INK)}${[-92, -78, -64, -50, -36, -22].map((y, i) => box(-34, y, [68, 56, 64, 48, 66, 38][i], 6, MIST)).join("")}<rect class="scan" x="-58" y="-126" width="116" height="7" rx="4" fill="${RED}"/>`,
  portfolio: `${box(-84, -112, 168, 98, INK, 10)}${box(-76, -96, 152, 74, "#fff", 4)}${box(-64, -84, 60, 50, SUN, 4)}${[-84, -70, -56].map((y, i) => box(8, y, [56, 44, 52][i], 7, MIST)).join("")}${box(-22, -14, 44, 14, SLATE, 2)}<path class="point" fill="${RED}" stroke="#fff" stroke-width="3" d="M20-52l30 12-13 5-5 13z"/>`,
  predict: `<circle cy="-66" r="62" fill="${INK}"/><circle cy="-66" r="51" fill="${CREAM}"/>${[0, 90, 180, 270].map((a) => `<path d="M0-108v9" stroke="${INK}" stroke-width="5" transform="rotate(${a} 0 -66)"/>`).join("")}<g class="needle"><path fill="${RED}" d="M-9-66 0-108l9 42z"/><path fill="${SLATE}" d="M-9-66 0-24l9-42z"/></g><circle cy="-66" r="5" fill="#fff"/>`,
  shortlist: `${pole(0, 138, 9)}<path class="arm" fill="${CREAM}" d="M-10-128h72l18 15-18 15h-72z"/><path class="arm b" fill="${RED}" d="M10-90h-72l-18 15 18 15h72z"/><path class="arm c" fill="${SUN}" stroke="${INK}" stroke-width="3" d="M-10-52h54l16 13-16 13h-54z"/>`,
  scholarships: `<g class="kite"><path fill="${RED}" d="M20-148l38 40-38 44-38-44z"/><path fill="${SUN}" d="M20-148v84l-38-44z"/><path d="M20-64q-14 18 4 30t-8 34" fill="none" stroke="${INK}" stroke-width="3"/>${[[18, -48], [24, -30]].map(([x, y]) => `<path fill="${INK}" d="M${x} ${y}l-9-5v10l18-10v10z"/>`).join("")}</g>`,
  finance: `${[0, 1, 2, 3, 4].map((i) => `<g class="coin" style="--i:${i}">${box(-78, -14 - i * 15, 66, 13, i % 2 ? SUN : CREAM, 6, `stroke="${INK}" stroke-width="3"`)}</g>`).join("")}${[0, 1, 2].map((i) => `<g class="coin" style="--i:${i + 3}">${box(4, -14 - i * 15, 66, 13, i % 2 ? CREAM : SUN, 6, `stroke="${INK}" stroke-width="3"`)}</g>`).join("")}<g class="spin"><circle cx="37" cy="-84" r="26" fill="${SUN}" stroke="${INK}" stroke-width="4"/><path d="M27-97h20M27-89h20M30-97q16 0 16 8t-16 8l14 14" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g>`,
  community: `${box(-46, -12, 92, 11, "#6b4630", 5, 'transform="rotate(9 0 -6)"')}${box(-46, -12, 92, 11, "#8a5a3c", 5, 'transform="rotate(-9 0 -6)"')}<path class="fire" fill="${RED}" d="M0-14c-34 0-36-34-18-54 4 12 12 12 12 0 0-18 8-28 20-38-2 18 22 32 22 60 0 20-16 32-36 32z"/><path class="fire b" fill="${SUN}" d="M0-14c-18 0-20-18-10-30 4 8 8 6 10-10 10 8 18 18 18 28 0 8-8 12-18 12z"/>${[-14, 8, 22].map((x, i) => `<circle class="spark" style="--i:${i}" cx="${x}" cy="-88" r="3" fill="${SUN}"/>`).join("")}`,
  notifications: `<path d="M-44 0V-112H18" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><g class="bellring"><path d="M8-112v14" stroke="${INK}" stroke-width="4"/><path fill="${SUN}" stroke="${INK}" stroke-width="4" d="M-22-46q8-8 8-26a22 26 0 0 1 44 0q0 18 8 26z"/><circle cx="8" cy="-38" r="7" fill="${INK}"/></g>`,
  sources: `${pole(0, 60, 10)}<path fill="${INK}" d="M-34-60h68l-8 12h-52z"/>${box(-26, -112, 52, 52, SUN, 4)}<path fill="${INK}" d="M-34-112 0-138l34 26z"/><rect class="blink" x="-14" y="-104" width="28" height="36" rx="12" fill="#fff"/>`,
  onboarding: `<path fill="${SLATE}" d="M-92 0-30-104-2-62 24-118 96 0z"/><path fill="#fff" d="M24-118 2-70l14 8 10-10 14 14 10-16z"/>${pole(24, 146, 4)}${flag(26, -146)}`,
  profile: `${[["#39475a", 70, 0], ["#8a94a3", 56, 27], ["#f7f3e6", 44, 51], ["#e8482b", 30, 72]].map(([fill, w, up], i) => `<ellipse class="hop" style="--i:${i}" cy="${-15 - up}" rx="${w}" ry="${15 - i}" fill="${fill}"/>`).join("")}`,
};
LANDMARKS.admin = LANDMARKS.sources;

const hill = (w, h, base, high, wave, shift) => {
  const y = (x) => h - base - high * (Math.sin(x / wave + shift) * 0.6 + Math.sin(x / (wave * 0.47) + shift * 2.3) * 0.4);
  const line = Array.from({ length: Math.ceil(w / 24) + 1 }, (_, i) => `L${i * 24} ${y(i * 24).toFixed(1)}`).join("");
  return { y, path: `M0 ${h}${line}V${h}z` };
};
const HIKER = `<g class="hiker"><g class="legs" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"><path d="M0-15 0 0"/><path d="M0-15 0 0"/></g><path d="M0-31V-15" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path fill="${RED}" d="M-13-33h9v17h-6q-5 0-5-6z"/><circle cx="1.500" cy="-40" r="6" fill="${INK}"/><path d="M2-28l8 8" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/><path d="M11-27 14 0" stroke="${INK}" stroke-width="2.500" stroke-linecap="round"/></g>`;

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
  const spot = wide ? Math.min(w * 0.74, 980) : w - 74, size = wide ? Math.min(1, (h - 40) / 150) : 0.52;
  const cloud = (x, y, k, cls) => `<g class="drift ${cls}"><path transform="translate(${x} ${y}) scale(${k})" fill="#fff" fill-opacity="${name === "night" ? 0.12 : 0.75}" d="M0 30q0-15 16-15 4-15 22-15 16 0 21 13 6-3 12 0 9-1 12 17z"/></g>`;
  const stars = name === "night" ? Array.from({ length: Math.round(w / 34) }, (_, i) => `<circle class="star" style="--i:${i % 7}" cx="${(i * 197) % w}" cy="${(i * 53) % (h * 0.6)}" r="${1 + (i % 3) * 0.5}" fill="#fff"/>`).join("") : "";
  const bird = (y, i) => `<g class="bird" style="--y:${y}px;--i:${i};--w:${w}px"><path d="M-9-4Q-4-8 0 0 4-8 9-4" fill="none" stroke="${s.ink}" stroke-width="2.500" stroke-linecap="round"/></g>`;
  draw(sky, html`<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${drawing(`
    <defs><linearGradient id="light" x2="0" y2="1"><stop stop-color="${s.top}"/><stop offset="1" stop-color="${s.low}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#light)"/>${stars}
    <g class="deep" style="--d:-6px" opacity="${name === "night" && !wide ? 0.16 : 1}"><circle cx="${w * across}" cy="${h * (name === "day" ? 0.34 : 0.46)}" r="${wide ? 52 : 34}" fill="${s.sun}"/>${name === "night" ? `<circle cx="${w * across + 20}" cy="${h * 0.46 - 12}" r="44" fill="${s.top}"/>` : ""}</g>
    ${cloud(w * 0.5, 22, 0.9, "")}${cloud(w * 0.86, 54, 1.2, "slow")}${wide ? cloud(w * 0.24, 8, 0.7, "slow") : ""}
    ${name === "night" ? "" : bird(h * 0.3, 0) + bird(h * 0.24, 1)}
    <g class="deep" style="--d:-12px"><path transform="translate(-20) scale(${1 + 40 / w} 1)" fill="${s.far}" d="${far.path}"/></g>
    <g class="deep" style="--d:-22px"><path transform="translate(-30) scale(${1 + 60 / w} 1)" fill="${s.mid}" d="${mid.path}"/></g>
    <g transform="translate(${spot} ${near.y(spot) + 4}) scale(${size})"><g class="mark">${LANDMARKS[page] || ""}</g></g>
    <path fill="#fff" d="${near.path}"/>
    <path class="track" d="M${Array.from({ length: Math.ceil(w / 24) + 1 }, (_, i) => `${i * 24} ${(near.y(i * 24) + 7).toFixed(1)}`).join("L")}" fill="none" stroke="${INK}" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 11"/>
    <g id="walker">${HIKER}</g>`)}</svg>`);
  sky.dataset.reach = spot - (wide ? 110 : 62);
  walkTo(goal, false);
}

/** Sends the hiker part of the way along the trail, from 0 to 1. */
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
  walker.classList.add("going");
  walking = walker.animate(Array.from({ length: steps + 1 }, (_, i) => ({ transform: at(from + ((to - from) * i) / steps) })), { duration: Math.min(9000, 900 + Math.abs(to - from) * 11), easing: "cubic-bezier(.3,0,.5,1)" });
  walking.onfinish = () => walker.classList.remove("going");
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
