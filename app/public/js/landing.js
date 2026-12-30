import { $, $$, count, draw, html, still } from "./core.js";
import { estimateAdmission } from "./admit-math.js";
import { countries, courses, hills, plots, range, resume } from "./home-data.js";
import { monthly } from "./loan-math.js";
import { middle, shareBelow } from "./odds.js";
import { scatter, squares } from "./plots.js";
import { lakh, money, percent, rupees } from "./text.js";

const dollars = (n) => money(n, "USD");
const short = (n) => `$${Math.round(n / 1000)}k`;
/** A row of buttons where one is chosen. */
function choices(el, names, choose) {
  draw(el, html`${names.map((n, i) => html`<button type="button" data-i="${i}">${n}</button>`)}`);
  const pick = (i) => {
    $$("button", el).forEach((b, k) => b.setAttribute("aria-pressed", k === i));
    choose(i);
  };
  el.addEventListener("click", (e) => e.target.dataset.i && pick(Number(e.target.dataset.i)));
  pick(0);
}

// ---- The hills ----
const FILLS = ["#f8cb4a", "#f0b040", "#dd9044", "#a95a34", "#8b4d46", "#4c4253", "#1b2430"];
const svg = $("#hills"), walk = $("#walk");
let X, tall, skyline;
function landscape(first) {
  const w = svg.clientWidth, h = svg.clientHeight, phone = w < 700;
  const side = phone ? 0 : Math.max(20, (w - 1200) / 2);
  X = (pay) => side + ((pay - range.from) / (range.to - range.from)) * (w - side * 2);
  const ground = h - 34, gap = (ground - h * (phone ? 0.36 : 0.44)) / (hills.length - 1);
  tall = h * (phone ? 0.27 : 0.33);
  skyline = hills[0].outline.map(() => ground);
  const labels = [];
  draw(svg, html`<g>${hills.map((hill, i) => {
    const base = ground - (hills.length - 1 - i) * gap;
    const y = (v) => (base - (v / 100) * tall).toFixed(1);
    const at = hill.outline.map((v, k) => [X(range.from + k * range.step), Number(y(v))]);
    // Each corner becomes a bend, so the outline reads as a hillside.
    const line = `L${at[0].join(" ")}${at.slice(1, -1).map((p, k) => `Q${p.map((n) => n.toFixed(1)).join(" ")} ${((p[0] + at[k + 2][0]) / 2).toFixed(1)} ${((p[1] + at[k + 2][1]) / 2).toFixed(1)}`).join("")}`;
    skyline = skyline.map((top, k) => Math.min(top, at[k][1]));
    const peak = range.from + hill.outline.indexOf(100) * range.step;
    const tx = Math.min(w - 74, Math.max(74, X(peak)));
    labels.push(html`<g class="${i > 2 ? "light" : ""}" stroke="${FILLS[i]}" transform="translate(${tx} ${Number(y(100)) + (phone ? 20 : 26)})"><text class="name">${phone ? hill.name.replace(" engineering", " eng.").replace(/ (science|administration)$/, i ? "" : " science") : hill.name}</text><text class="says" y="${phone ? 15 : 19}"></text></g>`);
    return html`<g class="hill"><path fill="${FILLS[i]}" d="M0 ${h}V${y(hill.outline[0])}${line}L${w} ${y(hill.outline.at(-1))}V${h}z"/></g>`;
  })}</g>
  <path class="ground" d="M${X(range.from)} ${ground + 2}H${X(range.to)}"/>
  ${[40, 80, 120, 160].map((k) => html`<text class="tick" x="${X(k * 1000)}" y="${h - 10}">$${k},000</text>`)}
  <g id="pole"><path/><rect x="-64" width="128" height="30" rx="7"/><text></text></g><g class="labels">${labels}</g>`);
  svg.dataset.ground = ground;
  read();
  if (first && !still) $$(".hill", svg).forEach((g, i) => g.animate([{ transform: `translateY(${tall + 60}px)` }, { transform: "none" }], { duration: 1100, delay: i * 90, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
}
let moved = false;
function read() {
  const pay = Number(walk.value);
  // The sign stands just clear of the highest hill at this point.
  const top = skyline[Math.min(skyline.length - 1, Math.max(0, Math.round((pay - range.from) / range.step)))] - 46;
  $("#pole", svg).setAttribute("transform", `translate(${Math.min(svg.clientWidth - 66, Math.max(66, X(pay)))} 0)`);
  $("#pole path", svg).setAttribute("d", `M0 ${top + 30}V${svg.dataset.ground}`);
  $("#pole rect", svg).setAttribute("y", top);
  $("#pole text", svg).setAttribute("y", top + 20);
  $("#pole text", svg).textContent = `${dollars(pay)} a year`;
  $$(".says", svg).forEach((t, i) => (t.textContent = moved ? `${percent(1 - shareBelow(hills[i].pays, pay / 100))} pay more` : `${dollars(hills[i].median)} is typical`));
  walk.setAttribute("aria-valuetext", `${dollars(pay)}. ${hills.map((hill) => `${hill.name}: ${percent(1 - shareBelow(hill.pays, pay / 100))} of programmes pay more`).join(". ")}`);
}
const stroll = (value) => {
  moved = true;
  walk.value = value;
  read();
};
walk.addEventListener("input", () => stroll(walk.value));
$(".hero .hills").addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch" || e.target === walk) return;
  const box = svg.getBoundingClientRect(), a = X(range.from), b = X(range.to);
  stroll(range.from + ((e.clientX - box.left - a) / (b - a)) * (range.to - range.from));
});
let size = 0;
new ResizeObserver(() => {
  if (svg.clientWidth === size) return;
  landscape(!size);
  size = svg.clientWidth;
}).observe(svg);

// ---- Pay against cost ----
choices($("#fields"), plots.map((p) => p.name), (i) => {
  const points = plots[i].points.map(([name, x, y]) => ({ name, x, y, note: `Costs about ${dollars(x)} a year. Graduates earned a median of ${dollars(y)} a year later.` }));
  const byPay = [...points].sort((a, b) => a.y - b.y), low = byPay[0], high = byPay.at(-1);
  const mid = { x: middle(points.map((p) => p.x)), y: middle(points.map((p) => p.y)) };
  const bargains = points.filter((p) => p.x < mid.x && p.y > mid.y).length;
  $("#spread").textContent = `${plots[i].name}: ${dollars(low.y)} at ${low.name}, ${dollars(high.y)} at ${high.name}. Of these ${points.length} programmes, ${bargains} cost less than the middle one and still pay more. They are the dots in the top left.`;
  scatter($("#scatter"), {
    points, middle: mid, label: `${points.length} programmes, by yearly cost and by pay one year after graduating.`,
    x: { name: "Cost for a year, with living", format: short }, y: { name: "Median pay after one year", format: short },
  });
});

// ---- Admit estimate ----
let open = 2;
const asha = () => {
  const v = (id) => Number($(`#${id}`).value);
  return { bachelors_gpa: v("gpa"), bachelors_gpa_scale: 10, gre_total: v("gre"), ielts_overall: v("ielts"), total_work_exp_months: v("work"), projects_count: 2 };
};
function estimates() {
  const profile = asha();
  $("#gpa-o").textContent = profile.bachelors_gpa.toFixed(1);
  $("#gre-o").textContent = profile.gre_total;
  $("#ielts-o").textContent = profile.ielts_overall.toFixed(1);
  $("#work-o").textContent = profile.total_work_exp_months;
  const all = courses.map((c) => estimateAdmission(profile, { undergrad_admission_rate: c.rate }));
  const tracks = $("#tracks");
  if (!tracks.children.length) {
    draw(tracks, html`<div class="zones" aria-hidden="true"><span>Dream</span><span>Reach</span><span>Moderate</span><span>Safety</span></div>${courses.map((c, i) => html`<button type="button" data-open="${i}"><b>${c.university.replace("The University of", "University of")}</b><strong></strong><i><u></u></i></button>`)}`);
  }
  $$("[data-open]", tracks).forEach((b, i) => {
    b.setAttribute("aria-pressed", i === open);
    b.style.setProperty("--n", all[i].probability * 100);
    $("strong", b).textContent = `${all[i].category}, ${percent(all[i].probability)}`;
  });
  const e = all[open];
  $("#ledger-name").textContent = `How ${courses[open].university.replace("The University of", "University of")} got to ${percent(e.probability)}`;
  draw($("#ledger"), html`<tr><td>Starts from how many it admits</td><td class="num">${Math.round(e.start.value * 100)}</td></tr>${e.steps.map((s) => html`<tr class="${s.change < 0 ? "down" : ""}"><td>${s.factor}</td><td class="num">${s.change > 0 ? "+" : s.change < 0 ? "−" : ""}${Math.abs(s.change * 100).toFixed(1).replace(/\.0$/, "")}</td></tr>`)}`);
}
$("#asha").addEventListener("input", estimates);
$("#tracks").addEventListener("click", (e) => {
  const b = e.target.closest("[data-open]");
  if (!b) return;
  open = Number(b.dataset.open);
  estimates();
});
estimates();

// ---- The loan ----
const calc = $("#calc");
function loan() {
  const v = (id) => Number($(`#${id}`).value);
  const principal = v("amt") * 1e5, rate = v("rate"), months = v("years") * 12, x = monthly(principal, rate, months, v("grace"));
  $("#amt-o").textContent = lakh(principal);
  $("#rate-o").textContent = `${rate.toFixed(2)}%`;
  $("#years-o").textContent = `${v("years")} years`;
  $("#grace-o").textContent = v("grace");
  count($("#emi"), x.emi, rupees);
  const shares = [];
  for (let left = x.owed, i = 0; i < months; i += 1) {
    const interest = (left * rate) / 1200;
    shares.push(interest / x.emi);
    left -= x.emi - interest;
  }
  const mostly = shares.filter((s) => s > 0.5).length, total = x.early + x.interest;
  draw($("#squares"), squares(months, (i) => shares[i]));
  $("#squares").setAttribute("aria-label", `${months} payments. In ${mostly} of them more than half is interest.`);
  $("#sum").textContent = `You borrow ${lakh(principal)} and pay back ${lakh(principal + total)}. ${lakh(x.early)} of the interest builds up before your first payment${mostly ? `, and it takes ${mostly} payments before most of your money goes towards the loan itself` : ""}.`;
}
calc.addEventListener("input", loan);
for (const form of [calc, $("#asha")]) form.addEventListener("submit", (e) => e.preventDefault());
loan();

// ---- Countries ----
const MEASURES = [
  { name: "Longest stay after a master's", key: "stay", text: (v) => `${v} months`, gap: "No fixed route" },
  { name: "Most work hours in term", key: "hours", text: (v) => `${v} hours a week`, gap: "Permit needed" },
  { name: "Least money for a year", key: "living", text: lakh, gap: "", less: true },
];
choices($("#measures"), MEASURES.map((m) => m.name), (i) => {
  const m = MEASURES[i], list = $("#signs");
  const before = new Map($$("li", list).map((li) => [li.dataset.name, li.getBoundingClientRect().top]));
  const rank = (c) => (c[m.key].value === null ? Infinity : m.less ? c[m.key].value : -c[m.key].value);
  const rows = [...countries].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const top = Math.max(...rows.map((c) => c[m.key].value || 0));
  draw(list, html`${rows.map((c) => html`<li data-name="${c.name}" style="--n:${((c[m.key].value || 0) / top) * 100}"><span>${c.name}</span><b>${c[m.key].value === null ? m.gap : m.text(c[m.key].value)}</b><small class="${c[m.key].status}">${{ official: "Official", secondary: "Reported", estimate: "Estimate" }[c[m.key].status]}</small></li>`)}`);
  if (still || !before.size) return;
  for (const li of $$("li", list)) li.animate([{ transform: `translateY(${before.get(li.dataset.name) - li.getBoundingClientRect().top}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.3,.7,.2,1)" });
});

// ---- The resume ----
const HEADS = new Set(["Education", "Experience", "Projects", "Skills"]);
choices($("#drafts"), ["First draft", "After the check"], (i) => {
  const { lines, score, notes } = resume[i];
  draw($("#sheet"), html`${lines.map((line, k) => html`<p class="${k ? (HEADS.has(line) ? "head" : i ? "fixed" : "weak") : "who"}"><span>${line}</span></p>`)}`);
  count($("#score"), score);
  draw($("#notes"), html`${i ? html`<li class="ok">Results have numbers</li><li class="ok">Points start with a verb</li><li class="ok">Tools are named</li><li class="ok">A link a reviewer can open</li>` : ""}${notes.map((n) => html`<li>${n}</li>`)}`);
});

// Refresh the counts from the live catalogue. The dated figures in the page stay if it fails.
fetch("/api/status")
  .then((r) => r.json())
  .then(({ data, features }) => {
    $("#google").hidden = !features.google;
    if (!Object.values(data).every((n) => n > 0)) return;
    for (const [name, n] of Object.entries(data)) $(`[data-count=${name}]`).textContent = n.toLocaleString("en-IN");
    $("#stamp").textContent = "Counted from the live catalogue just now.";
  })
  .catch(() => {});

const burger = $(".burger"), links = $("#links");
const menu = (on) => {
  links.classList.toggle("open", on);
  burger.setAttribute("aria-expanded", String(on));
};
burger.addEventListener("click", () => menu(!links.classList.contains("open")));
links.addEventListener("click", (e) => e.target.closest("a") && menu(false));
document.addEventListener("keydown", (e) => e.key === "Escape" && menu(false));
