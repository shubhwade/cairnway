import { $, $$, api, count, draw, drawing, empty, failed, html, me, percent, query, shortlist, still, toast, webLink } from "./core.js";
import { bars } from "./charts.js";
import { stone } from "./stones.js";
import { skyAt } from "./scene.js";

const SHAPES = [[330, 80, "#39475a", "#6f8098", "#fff"], [278, 70, "#8a94a3", "#c3cad4", "#1b2430"], [240, 64, "#f7f3e6", "#fff", "#1b2430"], [198, 58, "#5b6b80", "#93a2b6", "#fff"], [158, 52, "#c3cad4", "#eef1f5", "#1b2430"], [126, 46, "#e8482b", "#ff8d72", "#fff"]];

/** Placed stones are solid. The ones still to place are outlines you can press. */
function cairn(steps) {
  let y = 468;
  const parts = SHAPES.map(([w, h, fill, light, ink], i) => {
    const step = steps[i];
    const x = 300 + [0, 9, -8, 7, -5, 3][i];
    const body = step.done
      ? stone(x, y, w, h, fill, light)
      : stone(x, y, w, h, "#ffffff99", "none").replace("/>", ' stroke="#1b2430" stroke-opacity=".6" stroke-width="2.5" stroke-dasharray="7 7"/>');
    const label = html`<a class="spot" href="${step.href}" aria-label="${step.name}: ${step.done ? "placed" : "not placed yet"}"><g class="stone ${step.done ? "set" : ""}">${drawing(body)}<text x="${x}" y="${y - h * 0.36}" fill="${step.done ? ink : "#1b2430"}">${step.name}</text></g></a>`;
    y -= h - 3;
    return label;
  });
  const time = skyAt(new Date().getHours());
  const ridge = { dawn: ["#f0a878", "#cf7f5c"], day: ["#f6b93b", "#c9803a"], dusk: ["#e07a4d", "#a4544a"], night: ["#4a5f85", "#31425f"] }[time];
  const paper = { dawn: "#ffd9b0", day: "#ffd23f", dusk: "#f9b071", night: "#22304a" }[time];
  const cloud = (x, y, k, slow) => `<g class="drift ${slow}"><path transform="translate(${x} ${y}) scale(${k})" fill="#fff" fill-opacity="${time === "night" ? 0.12 : 0.8}" d="M0 30q0-15 16-15 4-15 22-15 16 0 21 13 6-3 12 0 9-1 12 17z"/></g>`;
  const air = `<rect x="-600" y="-200" width="1800" height="760" fill="${paper}"/>${time === "night" ? Array.from({ length: 34 }, (_, i) => `<circle class="star" style="--i:${i % 7}" cx="${-240 + ((i * 197) % 1080)}" cy="${(i * 53) % 260}" r="1.8" fill="#fff"/>`).join("") : ""}<g class="deep" style="--d:-14px"><circle cx="300" cy="190" r="165" fill="${time === "night" ? "#f7f3e6" : "#fff3c4"}"/></g>${cloud(20, 60, 1.3, "")}${cloud(430, 120, 1.7, "slow")}<g class="bird" style="--y:80px;--i:0;--w:700px"><path d="M-9-4Q-4-8 0 0 4-8 9-4" fill="none" stroke="#1b2430" stroke-width="2.5" stroke-linecap="round"/></g>`;
  draw($("#cairn"), html`${drawing(`${air}<path fill="${ridge[0]}" d="M-300 560V330c110-40 170-90 270-70s120 60 230 40 150-80 260-60 150 60 240 50 120-40 200-40v310z"/><path fill="${ridge[1]}" d="M-300 560V410c140-10 210-60 340-46s180 50 300 40 180-50 290-44 160 30 270 24v176z"/><path fill="#1b2430" d="M-300 560V478c190-10 330-18 480-18s360 10 720 24v76z"/>`)}${parts}`);
  if (still) return;
  $$("#cairn .set").forEach((el, i) =>
    el.animate(
      [{ transform: "translateY(-520px) rotate(-6deg)", easing: "cubic-bezier(.5,0,.9,.5)" }, { transform: "scale(1.05,.86)", offset: 0.6 }, { transform: "translateY(-11px) rotate(1.5deg)", offset: 0.78 }, { transform: "none" }],
      { duration: 720, delay: 120 + i * 170, fill: "backwards" },
    ),
  );
  setTimeout(sway, 1900);
}

/** The pile leans away from the pointer and settles like something heavy. */
function sway() {
  const svg = $("#cairn"), stones = $$("#cairn .stone");
  let lean = 0, speed = 0, push = 0, running = false;
  const step = () => {
    speed = (speed + (push - lean) * 0.06) * 0.9;
    lean += speed;
    stones.forEach((el, i) => (el.style.transform = `translateX(${(lean * i * i * 0.55).toFixed(2)}px) rotate(${(lean * i * 0.32).toFixed(2)}deg)`));
    running = Math.abs(speed) + Math.abs(push - lean) > 0.004;
    if (running) requestAnimationFrame(step);
  };
  const go = (to) => {
    push = to;
    if (!running) {
      running = true;
      requestAnimationFrame(step);
    }
  };
  svg.addEventListener("pointermove", (e) => {
    const box = svg.getBoundingClientRect();
    go(((e.clientX - box.left) / box.width - 0.5) * -2.4);
  });
  svg.addEventListener("pointerleave", () => go(0));
}

async function load() {
  const [user, { profile }, complete, { resumes }, { predictions }, { matched }, saved, board, loans] = await Promise.all([
    me(), api("/api/profile"), api("/api/profile/completeness"), api("/api/resumes"), api("/api/predictions"), api("/api/scholarships/matched"),
    api("/api/scholarships?saved=1&limit=1"), shortlist.load(), api("/api/loans"),
  ]);
  if (user?.name) $("#hello").textContent = `${user.name.split(" ")[0]}'s plan`;
  const steps = [
    { name: "Profile", href: "/profile", done: complete.percent >= 75, todo: `Your profile is ${complete.percent}% complete. Next: ${complete.missing.slice(0, 3).join(", ").toLowerCase()}.` },
    { name: "Resume", href: "/resume", done: resumes.some((r) => r.analysis_status === "done"), todo: "Add a resume and see what a reviewer would question." },
    { name: "Admit estimate", href: "/predict", done: predictions.length > 0, todo: "Estimate a few courses to see which are safe and which are a reach." },
    { name: "Scholarships", href: "/scholarships?view=matched", done: saved.total > 0, todo: "Save a scholarship you would apply for." },
    { name: "Loan plan", href: "/finance", done: profile.max_loan_lakhs > 0 || loans.loans.length > 0, todo: "Work out a loan you could repay, and save it as your limit." },
    { name: "Shortlist", href: "/shortlist", done: Object.values(board).flat().length > 0, todo: "Put your first university on the board." },
  ];
  cairn(steps);
  const left = steps.find((s) => !s.done);
  draw($("#next"), html`<h2>${left ? `Next stone: ${left.name.toLowerCase()}` : "Every stone is placed"}</h2><p>${left ? left.todo : "Keep it current: move your shortlist along, and check each deadline on the university's own page."}</p><div><a class="btn sun" href="${left ? left.href : "/shortlist"}">${left ? "Place it" : "Open my shortlist"}</a></div><ol>${steps.map((s) => html`<li><a class="${s.done ? "set" : ""}" href="${s.href}"><i></i>${s.name}</a></li>`)}</ol>`);

  count($("#overall"), profile.overall_profile_score || 0);
  draw($("#scores"), bars([["Academics", profile.academic_score], ["Tests", profile.test_score], ["Work", profile.work_exp_score], ["Research", profile.research_score], ["Activities", profile.extracurric_score], ["Finances", profile.financial_health_score]].map(([name, v]) => ({ name, value: Math.round(v || 0) }))));

  // Show each course once, with its latest estimate.
  const latest = [...new Map([...predictions].reverse().map((p) => [p.course_id, p])).values()].reverse().slice(0, 4);
  draw($("#estimates"), latest.length
    ? html`${latest.map((p) => html`<a href="/course-detail?id=${p.course_id}"><div><h3>${p.course_name}</h3><p>${p.university_name}</p></div><div class="side-note">${percent(p.admit_probability)}<span class="tag ${p.admit_category}">${p.admit_category}</span></div></a>`)}`
    : empty("No estimates yet", "Pick a course and see each step of the estimate.", ["Estimate a course", "/predict"]));
  draw($("#awards"), matched.length
    ? html`${matched.slice(0, 4).map((s) => html`<li><div><h3><a href="${webLink(s.application_url)}" target="_blank" rel="noreferrer">${s.name}</a></h3><p>${s.provider}. ${s.reasons[0]}.</p></div>${s.saved ? html`<span class="tag done">Saved</span>` : ""}</li>`)}`
    : empty("No matches", "Add your target countries and degree to find some.", ["Edit profile", "/profile#targets"]));
  draw($("#resumes"), resumes.length
    ? html`${resumes.slice(0, 3).map((r) => html`<a href="/resume?id=${r.id}"><div><h3>${r.file_name}</h3><p>${r.is_primary ? "Used in your estimates" : "Not used in estimates"}</p></div><div class="side-note">${r.ai_score_overall === null ? html`<span class="tag failed">Not read</span>` : `${Math.round(r.ai_score_overall)} of 100`}</div></a>`)}`
    : empty("No resume yet", "The review checks what a reader looks for first.", ["Add a resume", "/resume"]));
}

if (query("verified")) toast("Your email is confirmed");
load().catch((err) => failed($("#next"), err));
