import { $, $$, draw, html, drawing, still } from "./core.js";

/** One line over time, with a crosshair that follows the pointer or the arrow keys. */
export function lineChart(el, { points, label, format, xLabel, band }) {
  const W = Math.round(Math.max(320, Math.min(760, el.clientWidth || 640))), H = W < 480 ? 240 : 300, left = 4, right = 4, top = 26, bottom = 34;
  const lastX = points.at(-1).x || 1;
  const highest = Math.max(...points.map((p) => p.y), 1);
  const X = (x) => left + (x / lastX) * (W - left - right);
  const Y = (y) => top + (1 - y / highest) * (H - top - bottom);
  // Always 61 points, so one shape can bend into the next.
  const height = (x) => {
    const i = Math.max(1, points.findIndex((p) => p.x >= x));
    const a = points[i - 1], b = points[i] || a;
    return b.x === a.x ? b.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  };
  const marks = Array.from({ length: 60 }, (_, i) => (i / 59) * lastX);
  marks.push(points.reduce((a, b) => (b.y > a.y ? b : a)).x);
  const path = marks.sort((a, b) => a - b).map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${Y(height(x)).toFixed(1)}`).join("");
  const before = $$("path[data-shape]", el).map((p) => p.getAttribute("d"));
  const peak = points.reduce((a, b) => (b.y > a.y ? b : a));
  const gap = 12 * Math.max(1, Math.ceil(lastX / 12 / (W / 90)));
  const ticks = Array.from({ length: Math.floor(lastX / gap) + 1 }, (_, i) => i * gap);
  const near = (x) => (x < W * 0.2 ? "start" : x > W * 0.8 ? "end" : "middle");
  draw(el, html`<div class="plot"><svg viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${label}">
    ${band ? drawing(`<rect x="${X(0)}" y="${top}" width="${X(band.to) - X(0)}" height="${H - top - bottom}" fill="var(--raise2)"/><text x="${X(0) + 8}" y="${H - bottom - 10}">${band.name}</text>`) : ""}
    ${drawing(`<path d="M${left} ${H - bottom}H${W - right}" stroke="var(--line2)"/><path data-shape d="${path}L${X(lastX)} ${H - bottom}L${left} ${H - bottom}z" fill="var(--raise)"/><path data-shape class="${before.length ? "" : "line"}" pathLength="1" d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`)}
    ${drawing(`<circle cx="${X(peak.x)}" cy="${Y(peak.y)}" r="5" fill="var(--way)" stroke="var(--ink)" stroke-width="1.5"/>`)}
    <text x="${X(peak.x)}" y="${Y(peak.y) - 11}" text-anchor="${near(X(peak.x))}">Most you owe: ${format(peak.y)}</text>
    ${ticks.map((m) => html`<text x="${X(m)}" y="${H - 10}" text-anchor="${near(X(m))}">${m ? xLabel(m) : "Start"}</text>`)}
    <g class="cross" visibility="hidden"><line y1="${top}" y2="${H - bottom}" stroke="var(--ink)"/><circle r="5" fill="var(--ink)" stroke="#fff" stroke-width="2"/></g></svg><div class="tip" hidden></div></div>`);
  const svg = $("svg", el), cross = $(".cross", el), tip = $(".tip", el);
  if (!still) {
    $$("path[data-shape]", el).forEach((p, i) => before[i] && p.animate([{ d: `path("${before[i]}")` }, { d: `path("${p.getAttribute("d")}")` }], { duration: 380, easing: "cubic-bezier(.3,.7,.3,1)" }));
  }
  let at = 0;
  const show = (i) => {
    at = Math.max(0, Math.min(points.length - 1, i));
    const p = points[at];
    cross.setAttribute("visibility", "visible");
    $("line", cross).setAttribute("x1", X(p.x));
    $("line", cross).setAttribute("x2", X(p.x));
    $("circle", cross).setAttribute("cx", X(p.x));
    $("circle", cross).setAttribute("cy", Y(p.y));
    tip.hidden = false;
    tip.textContent = `${xLabel(p.x)}: ${format(p.y)}`;
    const share = X(p.x) / W;
    tip.style.left = `${share * 100}%`;
    tip.style.translate = `${-share * 100}% 0`;
  };
  const hide = () => {
    cross.setAttribute("visibility", "hidden");
    tip.hidden = true;
  };
  svg.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    const month = (((e.clientX - box.left) / box.width) * W - left) / (W - left - right) * lastX;
    show(Math.round((month / lastX) * (points.length - 1)));
  });
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("blur", hide);
  svg.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) {
      e.preventDefault();
      show(at + step);
    }
  });
}

/** Slides bars that are already on the page to new values. False when the rows differ. */
export function moveBars(el, rows) {
  const old = $$(".bars > div", el);
  if (old.length !== rows.length) return false;
  old.forEach((row, i) => {
    row.children[1].textContent = rows[i].text ?? rows[i].value;
    row.children[2].style.setProperty("--n", Math.max(0, Math.min(100, rows[i].value)));
  });
  return true;
}

/** Labelled bars from 0 to 100. */
export const bars = (rows) => html`<div class="bars">${rows.map((r) => html`<div class="${r.hot ? "hot" : ""}"><span>${r.name}</span><span>${r.text ?? r.value}</span><i style="--n:${Math.max(0, Math.min(100, r.value))}"></i></div>`)}</div>`;
