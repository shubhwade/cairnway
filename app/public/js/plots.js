/** Plots shared by the analysis panels and the homepage. All answer to a pointer, a finger or the arrow keys. */
import { $, $$, draw, html } from "./core.js";

const nice = (top) => {
  const step = 10 ** Math.floor(Math.log10(top));
  return [0.1, 0.2, 0.25, 0.5, 1, 2].map((k) => k * step).find((s) => top / s <= 5) || step;
};
const ticks = (from, to) => {
  const step = nice(to - from), out = [];
  for (let v = Math.ceil(from / step) * step; v <= to; v += step) out.push(v);
  return out;
};

/**
 * Dots on two axes. Each point is { x, y, name, note, href, hot }. Dots glide when
 * the data changes. `x` and `y` are { name, format }.
 */
export function scatter(el, { points, x, y, label, middle, detail }) {
  const w = Math.round(Math.max(300, el.clientWidth || 640)), h = Math.round(Math.min(480, Math.max(300, w * 0.58)));
  const box = { left: 4, right: 14, top: 30, bottom: 46 };
  const span = (key) => {
    const all = points.map((p) => p[key]);
    const low = Math.min(...all), high = Math.max(...all), pad = (high - low || high || 1) * 0.05;
    return [Math.max(0, low - pad), high + pad];
  };
  const [x0, x1] = span("x"), [y0, y1] = span("y");
  const X = (v) => box.left + ((v - x0) / (x1 - x0)) * (w - box.left - box.right);
  const Y = (v) => h - box.bottom - ((v - y0) / (y1 - y0)) * (h - box.top - box.bottom);
  const r = points.length > 400 ? 3 : points.length > 120 ? 4 : 5;
  if (!$("svg.dots", el)) draw(el, html`<div class="plot"><svg class="dots" role="img" tabindex="0"><g class="grid"></g><g class="cloud"></g><g class="front"></g></svg></div><p class="reading" aria-live="polite"></p>`);
  const svg = $("svg", el), cloud = $(".cloud", svg), front = $(".front", svg), reading = $(".reading", el);
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("aria-label", label);
  draw($(".grid", svg), html`
    ${ticks(y0, y1).map((v) => html`<path d="M${box.left} ${Y(v)}H${w - box.right}"/><text x="${box.left}" y="${Y(v) - 5}">${y.format(v)}</text>`)}
    ${ticks(x0, x1).map((v) => html`<text x="${X(v)}" y="${h - 25}" text-anchor="middle">${x.format(v)}</text>`)}
    <path class="base" d="M${box.left} ${h - box.bottom}H${w - box.right}"/>
    <text class="axis" x="${box.left}" y="14">${y.name}</text><text class="axis" x="${w - box.right}" y="${h - 5}" text-anchor="end">${x.name}</text>
    ${middle ? html`<path class="mid" d="M${X(middle.x)} ${box.top}V${h - box.bottom}M${box.left} ${Y(middle.y)}H${w - box.right}"/>` : ""}`);
  const dots = $$("circle", cloud);
  const put = (dot, p) => {
    dot.setAttribute("r", r);
    dot.style.transform = `translate(${X(p.x).toFixed(1)}px,${Y(p.y).toFixed(1)}px)`;
    return dot;
  };
  points.forEach((p, i) => {
    if (dots[i]) put(dots[i], p);
    else cloud.append(put(document.createElementNS("http://www.w3.org/2000/svg", "circle"), p));
  });
  dots.slice(points.length).forEach((d) => d.remove());
  const flag = (p, cls) => {
    const px = X(p.x), py = Y(p.y), right = px < w * 0.55;
    return html`<g class="${cls}"><circle cx="${px}" cy="${py}" r="${r + 4}"/><text x="${px + (right ? r + 10 : -r - 10)}" y="${Math.max(24, py + 5)}" text-anchor="${right ? "start" : "end"}">${p.name}</text></g>`;
  };
  const hot = points.find((p) => p.hot);
  const say = (p) => draw(reading, detail ? detail(p) : html`<b>${p.name}</b> ${p.note}`);
  const show = (p) => {
    draw(front, html`${hot && hot !== p ? flag(hot, "hot") : ""}${p ? flag(p, p.hot ? "hot" : "near") : ""}`);
    if (p) say(p);
  };
  const order = [...points].sort((a, b) => a.x - b.x);
  let at = hot || null;
  const nearest = (e) => {
    const rect = svg.getBoundingClientRect(), px = ((e.clientX - rect.left) / rect.width) * w, py = ((e.clientY - rect.top) / rect.height) * h;
    return points.reduce((best, p) => {
      const d = (X(p.x) - px) ** 2 + (Y(p.y) - py) ** 2;
      return d < best.d ? { p, d } : best;
    }, { p: null, d: 60 ** 2 }).p;
  };
  svg.onpointermove = svg.onpointerdown = (e) => {
    const p = nearest(e);
    if (p && p !== at) show((at = p));
    svg.style.cursor = p?.href ? "pointer" : "";
  };
  svg.onclick = (e) => {
    const p = nearest(e);
    if (p?.href && matchMedia("(hover:hover)").matches) location.href = p.href;
  };
  svg.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === "Enter" && at?.href) location.href = at.href;
    if (!step) return;
    e.preventDefault();
    at = order[Math.min(order.length - 1, Math.max(0, order.indexOf(at) + step))];
    show(at);
  };
  show(at);
  if (!at) draw(reading, html`Point at a dot, or press the arrow keys, to read it.`);
}

/** Ranges with the middle half drawn thick and the median marked. Rows are { name, low, q1, median, q3, high, text, href }. */
export function ranges(rows, { from, to }) {
  const at = (v) => (((Math.min(to, Math.max(from, v)) - from) / (to - from)) * 100).toFixed(2);
  return html`<div class="ranges">${rows.map((r) => html`<a href="${r.href}"><b>${r.name}</b><span>${r.text}</span><i><u style="left:${at(r.low)}%;right:${100 - at(r.high)}%"></u><s style="left:${at(r.q1)}%;right:${100 - at(r.q3)}%"></s><em style="left:${at(r.median)}%"></em></i></a>`)}</div>`;
}

/** Changes either side of zero. Rows are { name, less, more } with `format` for the ends. */
export function swings(rows, format) {
  const top = Math.max(...rows.flatMap((r) => [Math.abs(r.less), Math.abs(r.more)]), 1e-9);
  return html`<div class="swings">${rows.map((r) => html`<div><b>${r.name}</b><span class="num">${format(r.less)}</span><i><u style="--n:${(Math.abs(r.less) / top) * 100}"></u><s style="--n:${(Math.abs(r.more) / top) * 100}"></s></i><span class="num">${format(r.more)}</span></div>`)}</div>`;
}

/** Where one value sits among others on a line. */
export function strip(values, own, format, less) {
  const known = values.filter((v) => v.value !== null);
  const low = Math.min(...known.map((v) => v.value)), high = Math.max(...known.map((v) => v.value));
  const at = (v) => ((v - low) / (high - low || 1)) * 100;
  const mine = known.find((v) => v.code === own);
  const rank = mine ? known.filter((v) => (less ? v.value < mine.value : v.value > mine.value)).length + 1 : null;
  return html`<div class="strip"><i>${known.map((v) => html`<a class="${v.code === own ? "own" : ""}" href="${v.href}" style="left:${at(v.value)}%" title="${v.name}: ${format(v.value)}"><span class="hide">${v.name}: ${format(v.value)}</span></a>`)}</i><p><span>${format(low)}</span><span>${rank ? `${rank === 1 ? "" : `Number ${rank}, `}${less ? "lowest" : "highest"}${rank === 1 ? "" : " first"} of ${known.length}` : "No fixed figure"}</span><span>${format(high)}</span></p></div>`;
}

/** Chances on one scale from 0 to 100%, ruled where Dream, Reach, Moderate and Safety meet. Rows are { name, href, note, chance, was, end }. */
export function chanceAxis(rows) {
  const at = (v) => (v * 100).toFixed(1);
  return html`<div class="axis ${rows.some((r) => r.end) ? "ends" : ""}"><div class="axis-head" aria-hidden="true"><div>${[["Dream", 0], ["Reach", 20], ["Moderate", 40], ["Safety", 70]].map(([name, n]) => html`<span style="--n:${n}">${name}</span>`)}</div></div>
    <ul>${rows.map((r) => html`<li style="--n:${at(r.chance)};--was:${at(r.was ?? r.chance)}"><div><h3>${r.href ? html`<a href="${r.href}">${r.name}</a>` : r.name}</h3><p>${r.note}</p></div><i>${r.was === undefined ? "" : html`<em></em><s></s>`}<u></u></i><b>${Math.round(r.chance * 100)}%${r.under ? html`<small>${r.under}</small>` : ""}</b>${r.end || ""}</li>`)}</ul></div>`;
}

/** What each course costs against the money there is. Rows are { name, note, cost }. */
export function costBars(rows, funds, format) {
  const top = Math.max(funds, ...rows.map((r) => r.cost)) * 1.02, share = (v) => ((v / top) * 100).toFixed(1);
  return html`<ul class="costs" style="--have:${share(funds)}">${rows.map((r) => html`<li><h3>${r.name}</h3><span>${format(r.cost)}<small>${!funds ? "" : r.cost > funds ? `${format(r.cost - funds)} short` : "covered"}</small></span><i style="--n:${share(r.cost)}"><u></u><s></s>${funds ? html`<em></em>` : ""}</i></li>`)}</ul>${funds ? html`<p class="key-line"><span style="--c:var(--ink)">Covered</span><span style="--c:var(--line2)">Short</span><span style="--c:var(--accent)">Your savings and largest loan, ${format(funds)}</span></p>` : ""}`;
}
