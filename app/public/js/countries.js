import { $, $$, countries, draw, failed, html, lakh, money, number, origin, query, rupees, still, toast } from "./core.js";
import { globeIn } from "./globe.js";
import { weigh } from "./odds.js";

const months = (n) => (n === null ? "No fixed route" : `${n} months`);
const line = (name, pick) => (list) => html`<tr><th scope="row">${name}</th>${list.map((c) => html`<td>${pick(c)}</td>`)}</tr>`;
const ROWS = [
  line("Money to show or spend for a year", (c) => html`<b>${lakh(c.living_cost_year_local * c.exchange_rate_to_inr)}</b><br />${money(c.living_cost_year_local, c.currency)}<br />${origin(c.rules.living_year)}`),
  line("Student visa fee", (c) => html`${c.student_visa_fee_local === null ? html`<b>Not published</b>` : html`<b>${rupees(c.student_visa_fee_local * c.exchange_rate_to_inr)}</b><br />${money(c.student_visa_fee_local, c.currency)}`}<br />${origin(c.rules.visa_fee_local)}`),
  line("Work during term", (c) => html`<b>${c.work_hrs_week_during_study === null ? "Permit needed" : `${number(c.work_hrs_week_during_study, 1)} hours a week`}</b><br />${origin(c.rules.work_hours)}`),
  line("Stay after a master's", (c) => html`<b>${months(c.post_study_work_months)}</b><br />${c.post_study_work_name || ""}<br />${origin(c.rules.post_study_months)}`),
  line("One unit of currency", (c) => `${c.currency} 1 = ₹${number(c.exchange_rate_to_inr, 2)}`),
];

const MEASURES = [
  { key: "living", name: "Low living costs", value: (c) => c.living_month_inr, less: true },
  { key: "stay", name: "Long stay after a master's", value: (c) => c.post_study_work_months },
  { key: "hours", name: "Many work hours in term", value: (c) => c.work_hrs_week_during_study },
  { key: "visa", name: "Low visa fee", value: (c) => (c.student_visa_fee_local === null ? null : c.student_visa_fee_local * c.exchange_rate_to_inr), less: true },
];
function weights(all) {
  const form = $("#weights");
  draw(form, html`${MEASURES.map((m, i) => html`<label class="slide"><span><b class="key" style="--k:${i}">${m.name}</b> <output></output></span><input name="${m.key}" type="range" min="0" max="10" value="${[8, 8, 4, 2][i]}" /></label>`)}`);
  const rank = () => {
    const w = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, Number(v)]));
    $$("output", form).forEach((o, i) => (o.textContent = w[MEASURES[i].key] || "Ignore"));
    const list = $("#ranking"), before = new Map($$("li", list).map((li) => [li.dataset.code, li.offsetTop]));
    draw(list, html`${weigh(all, MEASURES, w).map(({ row, parts, score }) => html`<li data-code="${row.code}"><a href="/country-detail?code=${row.code}">${row.name}</a><b>${Math.round(score * 100)}</b><i>${parts.map((p, i) => html`<u style="--k:${i};width:${p.score * 100}%"></u>`)}</i></li>`)}`);
    if (!still) for (const li of $$("li", list)) if (before.has(li.dataset.code)) li.animate([{ transform: `translateY(${before.get(li.dataset.code) - li.offsetTop}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.3,.7,.2,1)" });
  };
  form.addEventListener("input", rank);
  form.addEventListener("submit", (e) => e.preventDefault());
  rank();
}

countries().then((all) => {
  weights(all);
  const chosen = (query("codes") || "usa,uk,germany").split(",").filter((c) => all.some((x) => x.code === c)).slice(0, 3);
  $("#picks").insertAdjacentHTML("beforeend", String(html`${all.map((c) => html`<label><input type="checkbox" value="${c.code}" ${chosen.includes(c.code) ? "checked" : ""} />${c.name}</label>`)}`));
  const world = globeIn($("#globe"), { names: all, codes: chosen });
  const compare = () => {
    const codes = $$("#picks :checked").map((i) => i.value);
    const list = codes.map((code) => all.find((c) => c.code === code));
    draw($("#table"), list.length ? html`<table><thead><tr><td></td>${list.map((c) => html`<th scope="col"><a href="/country-detail?code=${c.code}">${c.name}</a></th>`)}</tr></thead><tbody>${ROWS.map((r) => r(list))}</tbody></table>` : html`<p>Choose at least one country.</p>`);
    world.choose(codes);
    history.replaceState(null, "", `?codes=${codes.join(",")}`);
  };
  $("#picks").addEventListener("change", (e) => {
    if ($$("#picks :checked").length > 3) {
      e.target.checked = false;
      toast("You can compare three at a time. Remove one first.", "bad");
      return;
    }
    compare();
  });
  compare();
  const cheapest = [...all].sort((a, b) => a.living_month_inr - b.living_month_inr);
  draw($("#list"), html`${cheapest.map((c) => html`<li><div><h3><a href="/country-detail?code=${c.code}">${c.name}</a></h3><p>${c.student_visa_name}. ${c.post_study_work_months ? `Up to ${c.post_study_work_months} months of work after study.` : "Work after study needs its own permit."}</p></div><div class="side-note">${rupees(c.living_month_inr)}<small>a month to live, ${c.rules.living_year.status === "official" ? "official figure" : "not an official figure"}</small></div></li>`)}`);
}, (err) => failed($("#list"), err));
