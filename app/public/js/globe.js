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
 * country. It draws only while it is on screen. Returns { choose(codes), face(lon, lat) }.
 */
export function globe(canvas, { names = [], codes = [] } = {}) {
  const c = canvas.getContext("2d");
  const style = getComputedStyle(document.documentElement), read = (name) => style.getPropertyValue(name).trim();
  const sea = read("--tint"), ink = read("--deep"), route = read("--ground");
  const mask = document.createElement("canvas");
  let chosen = [];
  let lon = HOME[0], lat = 18;
  let goal = null;
  let began = performance.now();
  let hold = null;
  let size = 0;
  let unit = 0; // lines and names stop growing on a very large globe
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
    c.fillStyle = sea;
    c.beginPath();
    c.arc(mid, mid, r, 0, 7);
    c.fill();
    // Land is engraved: parallel cuts through the ball, heavier on the side away from the light.
    const m = mask.getContext("2d");
    m.setTransform(c.getTransform());
    m.globalCompositeOperation = "source-over";
    m.clearRect(0, 0, size, size);
    m.fillStyle = "#fff";
    for (const ring of land) {
      const shape = nearSide(ring.map(turn));
      if (!shape.length) continue;
      m.beginPath();
      for (const p of shape) m.lineTo(...at(p));
      m.fill();
    }
    m.globalCompositeOperation = "source-atop";
    m.strokeStyle = ink;
    const gap = Math.max(4, unit / 88) / r;
    const lean = 0.2, rise = Math.cos(lean), near = Math.sin(lean);
    for (let shade = 0; shade < 5; shade += 1) {
      m.lineWidth = Math.max(0.7, unit / 460) * (0.8 + shade * 0.24);
      m.beginPath();
      for (let k = -1 + gap / 2; k < 1; k += gap) {
        const wide = Math.sqrt(1 - k * k);
        let pen = false;
        for (let s = 0; s <= 60; s += 1) {
          const x = wide * Math.cos(s * 0.10472), out = wide * Math.sin(s * 0.10472);
          const seen = k * near + out * rise > 0 && Math.min(4, Math.floor((x + 1) * 2.5)) === shade;
          if (seen || pen) m[pen ? "lineTo" : "moveTo"](...at([x, k * rise - out * near]));
          pen = seen;
        }
      }
      m.stroke();
    }
    c.drawImage(mask, 0, 0, size, size);
    c.strokeStyle = ink;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(mid, mid, r, 0, 7);
    c.stroke();

    const home = vector(HOME);
    const grown = still ? 1 : Math.min(1, (now - began) / 1400);
    chosen.forEach((code, i) => {
      const end = vector(PLACES[code]);
      const high = 0.05 + 0.035 * (i % 4);
      const point = (t) => {
        const p = turn(along(home, end, t));
        return [at(p, 1 + Math.sin(t * Math.PI) * high), p[2]];
      };
      c.strokeStyle = route;
      c.lineWidth = Math.max(2, unit / 150);
      c.lineCap = "round";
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
      pin(at(p), p[2], names.find((n) => n.code === code)?.name ?? countryName(names, code));
    });
  }
  /** The point travelling along a route. */
  function plane(x, y) {
    c.fillStyle = "#fff";
    c.strokeStyle = route;
    c.beginPath();
    c.arc(x, y, unit / 100, 0, 7);
    c.fill();
    c.stroke();
  }
  /** A marker and a name. */
  function pin([x, y], z, name, home = false) {
    if (z < 0.05) return;
    const s = unit / 60;
    c.fillStyle = home ? "#fff" : route;
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, s * 0.8, 0, 7);
    c.stroke();
    c.fill();
    c.font = `500 ${Math.max(13, unit / 32)}px Geist, sans-serif`;
    const left = x > size * 0.72;
    c.textAlign = left ? "right" : "left";
    c.lineWidth = 5;
    c.strokeStyle = "#fff";
    c.lineJoin = "round";
    c.fillStyle = ink;
    if (!name) return;
    // Names of close neighbours stack instead of overlapping.
    let line = y - s * 0.4;
    const tall = Math.max(16, unit / 24);
    while (labels.some(([lx, ly]) => Math.abs(lx - x) < unit * 0.3 && Math.abs(ly - line) < tall)) line += tall;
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
    unit = Math.min(size, 620);
    canvas.width = canvas.height = mask.width = mask.height = size * scale;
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
    canvas.setAttribute("aria-label", `A globe with a route from India to ${chosen.map((code) => countryName(names, code)).join(", ") || "nowhere yet"}. Drag it or use the arrow keys to turn it.`);
    if (PLACES[added]) {
      // Face the middle of the newest route, so both ends can be seen.
      const m = along(vector(HOME), vector(PLACES[added]), 0.55);
      goal = [Math.atan2(m[0], m[2]) / RAD, Math.min(45, Math.asin(m[1]) / RAD)];
    }
    again();
  }
  const face = (toLon, toLat) => {
    goal = [toLon, toLat];
    again();
  };
  choose(codes);
  return { choose, face };
}

export const globeIn = (el, options) => {
  const canvas = document.createElement("canvas");
  canvas.className = "globe";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  el.append(canvas);
  return globe($("canvas", el), options);
};
