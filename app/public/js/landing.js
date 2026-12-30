import { monthly as emiFor } from "./loan-math.js";
import { stone } from "./stones.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Hero cairn, bottom stone first.
const layers = [
  ["Your profile", 330, 88, "#39475a", "#6f8098", "#fff"],
  ["Resume check", 276, 76, "#8a94a3", "#c3cad4", "#1b2430"],
  ["Admit estimate", 236, 70, "#f7f3e6", "#ffffff", "#1b2430"],
  ["Scholarships", 190, 62, "#5b6b80", "#93a2b6", "#fff"],
  ["Loan plan", 146, 56, "#c3cad4", "#eef1f5", "#1b2430"],
  ["Shortlist", 118, 50, "#e8482b", "#ff8d72", "#fff"],
];
const cairn = $("#cairn");
let y = 734;
cairn.innerHTML = layers
  .map(([name, w, h, fill, light, ink], i) => {
    const x = 1085 + [0, 9, -8, 7, -5, 3][i];
    const s = `<g class="stone">${stone(x, y, w, h, fill, light)}<text x="${x}" y="${y - h * 0.36}" fill="${ink}" ${w < 130 ? 'style="font-size:19px"' : ""}>${name}</text></g>`;
    y -= h - 3;
    return s;
  })
  .join("");
const stones = $$(".stone", cairn);

// On small screens, frame the cairn below the text instead of cropping it.
const phone = matchMedia("(max-width: 700px)"), tablet = matchMedia("(max-width: 940px)");
const frame = () => $("#scene").setAttribute("viewBox", phone.matches ? "885 -380 400 1200" : tablet.matches ? "690 -380 750 1200" : "0 0 1440 820");
[phone, tablet].forEach((q) => q.addEventListener("change", frame));
frame();

const drop = (el, delay, from = -620) =>
  el.animate(
    [
      { transform: `translateY(${from}px) rotate(-7deg)`, easing: "cubic-bezier(.5,0,.9,.5)" },
      { transform: "translateY(0) scale(1.05,.86)", offset: 0.6, easing: "ease-out" },
      { transform: "translateY(-13px) rotate(1.5deg)", offset: 0.76, easing: "ease-in" },
      { transform: "translateY(0) scale(1.02,.96)", offset: 0.9 },
      { transform: "none" },
    ],
    { duration: 780, delay, fill: "backwards" },
  );
if (!still) {
  stones.forEach((s, i) => {
    drop(s, 250 + i * 260);
    s.addEventListener("pointerenter", () => {
      // Everything above the touched stone wobbles with it.
      stones.slice(i).forEach((t, k) =>
        t.animate(
          [{ transform: "none" }, { transform: `translateX(${4 + k * 2}px) rotate(1.4deg)` }, { transform: `translateX(${-3 - k}px) rotate(-1deg)` }, { transform: "none" }],
          { duration: 620, delay: k * 35, easing: "ease-in-out" },
        ),
      );
    });
  });

  // Ridges shift by depth as the pointer moves.
  const hero = $(".hero");
  const ridges = $$("[data-depth]", hero);
  let tx = 0, cx = 0, raf = 0;
  const step = () => {
    cx += (tx - cx) * 0.08;
    ridges.forEach((r) => r.setAttribute("transform", `translate(${(-cx * r.dataset.depth).toFixed(2)} 0)`));
    raf = Math.abs(tx - cx) > 0.002 ? requestAnimationFrame(step) : 0;
  };
  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    tx = e.clientX / innerWidth - 0.5;
    raf ||= requestAnimationFrame(step);
  });
}

// Names below were checked against the catalogue; the second run makes the loop seamless.
const names = ["University of Oxford", "Carnegie Mellon University", "University of Toronto", "Stanford University", "University of Edinburgh", "Massachusetts Institute of Technology", "University of Melbourne", "National University of Singapore", "University of Waterloo", "Georgia Institute of Technology", "University of Cambridge", "Technische Hochschule Köln"];
const run = (hide) => names.map((n) => `<span${hide}>${n}</span>`).join("");
$("#ticker").innerHTML = run("") + run(' aria-hidden="true"');

const I = "#1b2430", R = "#e8482b", W = "#fff", Y = "#ffd23f";
const rows = (x, yy, ws) => ws.map((w, i) => `<rect x="${x}" y="${yy + i * 15}" width="${w}" height="6" rx="3" fill="${i ? "#aeb7c4" : I}"/>`).join("");
const features = [
  ["Resume check", "Upload a resume and get profile gaps, ATS signals and specific next actions.",
    `<rect x="98" y="18" width="104" height="132" rx="8" fill="${W}"/>${rows(112, 36, [52, 76, 70, 76, 44, 66])}<circle cx="206" cy="58" r="21" fill="${R}"/><path d="M196 58l8 8 13-15" fill="none" stroke="${W}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`],
  ["Admit estimate", "Estimate your chances for a course from academics, tests, projects, work and budget fit.",
    `<path d="M80 122a70 70 0 0 1 140 0" fill="none" stroke="${W}" stroke-width="22" stroke-linecap="round"/><path d="M80 122a70 70 0 0 1 90-67" fill="none" stroke="${R}" stroke-width="22" stroke-linecap="round"/><g class="needle"><path d="M150 122l27-56" stroke="${I}" stroke-width="7" stroke-linecap="round"/></g><circle cx="150" cy="122" r="10" fill="${I}"/>`],
  ["Loan planning", "Understand repayment, break-even salary and monthly risk before you commit.",
    [34, 52, 74, 60, 44, 26].map((h, i) => `<rect x="${66 + i * 29}" y="${132 - h}" width="20" height="${h}" rx="5" fill="${i === 2 ? R : I}"/>`).join("") + `<path d="M56 138h188" stroke="${I}" stroke-width="4" stroke-linecap="round"/>`],
  ["Shortlist board", "Compare universities, deadlines, scholarships, living costs and your own notes.",
    [0, 1, 2].map((c) => `<rect x="${58 + c * 64}" y="22" width="54" height="112" rx="8" fill="${W}"/>` + [0, 1, 2].slice(c).map((_, r) => `<rect x="${64 + c * 64}" y="${32 + r * 30}" width="42" height="23" rx="5" fill="${c === 2 ? R : c ? Y : I}"/>`).join("")).join("")],
  ["Scholarship matching", "Rank awards by eligibility, deadline pressure and how practical they are to apply for.",
    `<path d="M126 84l-22 58 26-10 14 20 14-48zM174 84l22 58-26-10-14 20-14-48z" fill="${R}"/><circle cx="150" cy="66" r="44" fill="${Y}"/><circle cx="150" cy="66" r="31" fill="${W}"/><path d="M137 66l9 10 18-21" fill="none" stroke="${I}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`],
  ["Country guides", "Compare visas, work rights and living costs across countries, then go back to your saved plan.",
    `<path d="M58 40l60-16 64 16 60-16v90l-60 16-64-16-60 16z" fill="${W}"/><path d="M118 24v90M182 40v90" stroke="#aeb7c4" stroke-width="3"/><path d="M78 100c20-34 46 8 66-20s34-22 52-10" fill="none" stroke="${I}" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 11"/><path d="M200 72c-15-18-17-24-17-31a17 17 0 0 1 34 0c0 7-2 13-17 31z" fill="${R}"/><circle cx="200" cy="41" r="6" fill="${W}"/>`],
];
$("#six").innerHTML = features.map(([t, d, art]) => `<article><svg viewBox="0 0 300 160" aria-hidden="true">${art}</svg><h3>${t}</h3><p>${d}</p></article>`).join("");

// Workflow: each step carries one more stone.
const small = [[112, 40, "#39475a", "#6f8098"], [84, 34, "#aeb7c4", "#e4e8ee"], [56, 28, R, "#ff8d72"]];
$$("[data-stones]").forEach((svg) => {
  let b = 128;
  svg.innerHTML = small.slice(0, +svg.dataset.stones).map(([w, h, f, l], i) => {
    const s = `<g class="stone">${stone(80 + [0, 4, -3][i], b, w, h, f, l)}</g>`;
    b -= h - 2;
    return s;
  }).join("");
});
if (!still && "IntersectionObserver" in window) {
  const seen = new IntersectionObserver((es) => {
    es.forEach((e) => {
      if (!e.isIntersecting) return;
      seen.unobserve(e.target);
      const n = $$("#walk svg").indexOf(e.target);
      if (n >= 0) drop($(".stone:last-child", e.target), n * 220, -110);
      else $$("svg > *", e.target).forEach((p, i) => p.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: i * 45, easing: "ease-out", fill: "backwards" }));
    });
  }, { threshold: 0.35 });
  $$("#walk svg, #six article").forEach((el) => seen.observe(el));
}

const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const lakh = (n) => "₹" + (n / 1e5).toFixed(1).replace(/\.0$/, "") + " lakh";
const calc = $("#calc");
const draw = () => {
  const v = (id) => +$("#" + id).value;
  const p = v("amt") * 1e5, x = emiFor(p, v("rate"), v("years") * 12, v("grace"));
  $("#amt-o").textContent = lakh(p);
  $("#rate-o").textContent = v("rate").toFixed(2) + "%";
  $("#years-o").textContent = v("years") + " years";
  $("#grace-o").textContent = v("grace");
  $("#emi").textContent = inr(x.emi);
  const parts = [["You borrow", p, ""], ["Interest while you study", x.early, "hot"], ["Interest while you repay", x.interest, "hot"]];
  const top = Math.max(...parts.map((a) => a[1]), 1);
  const bars = $("#bars");
  if (!bars.children.length) bars.innerHTML = parts.map(([n, , c]) => `<section><div><span>${n}</span><span></span></div><i class="${c}"></i></section>`).join("");
  parts.forEach(([, n], i) => {
    $("span:last-child", bars.children[i]).textContent = lakh(n);
    $("i", bars.children[i]).style.width = Math.max(1, (n / top) * 100) + "%";
  });
};
calc.addEventListener("input", draw);
calc.addEventListener("submit", (e) => e.preventDefault());
draw();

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
const open = (on) => { links.classList.toggle("open", on); burger.setAttribute("aria-expanded", String(on)); };
burger.addEventListener("click", () => open(!links.classList.contains("open")));
links.addEventListener("click", (e) => e.target.closest("a") && open(false));
document.addEventListener("keydown", (e) => e.key === "Escape" && open(false));
