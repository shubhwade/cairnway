import { LAND } from "./land.js";
import { $, countryName, still } from "./core.js";
import { RAD, along, nearSide, vector } from "./sphere.js";

/** Where each flight lands: the capital or a main student city. */
const PLACES = {
  australia: [145, -37.8], canada: [-79.4, 43.7], france: [2.3, 48.9], germany: [13.4, 52.5], ireland: [-6.3, 53.3], japan: [139.7, 35.7],
  netherlands: [4.9, 52.4], newzealand: [174.8, -36.8], singapore: [103.8, 1.35], sweden: [18.1, 59.3], dubai: [55.3, 25.2], uk: [-0.1, 51.5], usa: [-74, 40.7],
};
const HOME = [77.2, 28.6];
const land = LAND.map((flat) => Array.from({ length: flat.length / 2 }, (_, i) => vector([flat[i * 2], flat[i * 2 + 1]])));

/**
 * A globe that can be turned by hand, with a flight from India to each chosen
 * country. It draws only while it is on screen. Returns { choose(codes) }.
 */
export function globe(canvas, { names = [], codes = [] } = {}) {
  const c = canvas.getContext("2d");
  let chosen = [];
  let lon = HOME[0], lat = 18;
  let goal = null;
  let began = performance.now();
  let hold = null;
  let size = 0;
  let frame = 0;
  let visible = true;
  let labels = [];

  function turn([x, y, z]) {
    const a = lon * RAD, b = lat * RAD;
    const x1 = x * Math.cos(a) - z * Math.sin(a), z1 = x * Math.sin(a) + z * Math.cos(a);
    return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
  }
  function draw(now) {
    const r = size * 0.43, mid = size / 2;
    const at = ([x, y], lift = 1) => [mid + x * r * lift, mid - y * r * lift];
    c.clearRect(0, 0, size, size);
    c.fillStyle = "#39475a";
    c.beginPath();
    c.arc(mid, mid, r, 0, 7);
    c.fill();
    c.fillStyle = "#ffd23f";
    for (const ring of land) {
      const shape = nearSide(ring.map(turn));
      if (!shape.length) continue;
      c.beginPath();
      for (const p of shape) c.lineTo(...at(p));
      c.fill();
    }
    // Evening falls on the right-hand side.
    c.save();
    c.beginPath();
    c.arc(mid, mid, r, 0, 7);
    c.arc(mid - r * 0.42, mid - r * 0.3, r * 1.12, 0, 7, true);
    c.clip("evenodd");
    c.fillStyle = "#1b243030";
    c.beginPath();
    c.arc(mid, mid, r, 0, 7);
    c.fill();
    c.restore();

    const home = vector(HOME);
    const grown = still ? 1 : Math.min(1, (now - began) / 1400);
    chosen.forEach((code, i) => {
      const end = vector(PLACES[code]);
      const high = 0.1 + 0.06 * i;
      const point = (t) => {
        const p = turn(along(home, end, t));
        return [at(p, 1 + Math.sin(t * Math.PI) * high), p[2]];
      };
      c.strokeStyle = "#e8482b";
      c.lineWidth = Math.max(2, size / 150);
      c.lineCap = "round";
      c.setLineDash([1, size / 52]);
      c.beginPath();
      let pen = false;
      for (let s = 0; s <= 60; s += 1) {
        const t = (s / 60) * grown;
        const [[x, y], z] = point(t);
        if (z < -0.12) pen = false;
        else {
          if (pen) c.lineTo(x, y);
          else c.moveTo(x, y);
          pen = true;
        }
      }
      c.stroke();
      c.setLineDash([]);
      const t = still ? 0.5 : grown < 1 ? grown : ((now - began) / 5200 + i * 0.3) % 1;
      const [[x, y], z] = point(t);
      if (z > -0.05) {
        const [[x2, y2]] = point(Math.min(1, t + 0.02));
        const [[x1, y1]] = point(Math.max(0, t - 0.02));
        plane(x, y, Math.atan2(y2 - y1, x2 - x1));
      }
    });
    labels = [];
    pin(at(turn(home)), turn(home)[2], "India", true);
    chosen.forEach((code) => {
      const p = turn(vector(PLACES[code]));
      pin(at(p), p[2], countryName(names, code));
    });
  }
  function plane(x, y, angle) {
    const s = size / 34;
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = "#fff";
    c.beginPath();
    for (const [px, py] of [[1, 0], [0.25, 0.16], [-0.15, 0.95], [-0.42, 0.95], [-0.2, 0.17], [-0.7, 0.14], [-0.92, 0.42], [-1.08, 0.42], [-0.95, 0], [-1.08, -0.42], [-0.92, -0.42], [-0.7, -0.14], [-0.2, -0.17], [-0.42, -0.95], [-0.15, -0.95], [0.25, -0.16]]) c.lineTo(px * s, py * s);
    c.fill();
    c.restore();
  }
  /** Three small stones and a name. */
  function pin([x, y], z, name, home = false) {
    if (z < 0.05) return;
    const s = size / 60;
    [[1.5, 0, "#1b2430"], [1.1, 1.1, home ? "#1b2430" : "#8a94a3"], [0.7, 2, home ? "#fff" : "#e8482b"]].forEach(([w, up, fill]) => {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(x, y - up * s, w * s, s * 0.62, 0, 0, 7);
      c.fill();
    });
    c.font = `700 ${Math.max(13, size / 30)}px "National Park", sans-serif`;
    const left = x > size * 0.72;
    c.textAlign = left ? "right" : "left";
    c.lineWidth = 4;
    c.strokeStyle = "#1b2430";
    c.lineJoin = "round";
    c.fillStyle = "#fff";
    // Names of close neighbours stack instead of overlapping.
    let line = y - s * 0.4;
    const tall = Math.max(16, size / 24);
    while (labels.some(([lx, ly]) => Math.abs(lx - x) < size * 0.3 && Math.abs(ly - line) < tall)) line += tall;
    labels.push([x, line]);
    c.strokeText(name, x + (left ? -2 : 2) * s, line);
    c.fillText(name, x + (left ? -2 : 2) * s, line);
  }

  function tick(now) {
    frame = 0;
    if (goal && !hold) {
      const dx = ((goal[0] - lon + 540) % 360) - 180, dy = goal[1] - lat;
      const share = still ? 1 : 0.07;
      lon += dx * share;
      lat += dy * share;
      if (Math.abs(dx) + Math.abs(dy) < 0.1) goal = null;
    } else if (!still && !hold) lon += Math.sin(now / 4200) * 0.03;
    draw(now);
    if (!still) again();
  }
  function again() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const scale = Math.min(2, devicePixelRatio || 1);
    size = canvas.clientWidth;
    canvas.width = canvas.height = size * scale;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    again();
  }
  canvas.addEventListener("pointerdown", (e) => {
    hold = [e.clientX, e.clientY, lon, lat];
    goal = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!hold) return;
    lon = hold[2] - (e.clientX - hold[0]) * 0.35;
    lat = Math.max(-70, Math.min(70, hold[3] + (e.clientY - hold[1]) * 0.35));
    again();
  });
  for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, () => (hold = null));
  canvas.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
    if (!step) return;
    e.preventDefault();
    goal = [lon + step[0], Math.max(-70, Math.min(70, lat + step[1]))];
    again();
  });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    again();
  }).observe(canvas);
  document.addEventListener("visibilitychange", again);
  document.fonts.ready.then(again);

  function choose(next) {
    const added = next.find((code) => !chosen.includes(code)) || next.at(-1);
    chosen = next.filter((code) => PLACES[code]);
    began = performance.now();
    canvas.setAttribute("aria-label", `A globe with a flight from India to ${chosen.map((code) => countryName(names, code)).join(", ") || "nowhere yet"}. Drag it or use the arrow keys to turn it.`);
    if (PLACES[added]) {
      // Face the middle of the newest route, so both ends can be seen.
      const m = along(vector(HOME), vector(PLACES[added]), 0.55);
      goal = [Math.atan2(m[0], m[2]) / RAD, Math.min(45, Math.asin(m[1]) / RAD)];
    }
    again();
  }
  choose(codes);
  return { choose };
}

export const globeIn = (el, options) => {
  const canvas = document.createElement("canvas");
  canvas.className = "globe";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  el.append(canvas);
  return globe($("canvas", el), options);
};
