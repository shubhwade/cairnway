import { $, api, countries, draw, failed, html, money, number, origin, query, rupees } from "./core.js";
import { bars } from "./charts.js";

let list;
async function load(code) {
  const c = list.find((x) => x.code === code);
  const { work, afterStudy, options } = await api(`/api/countries/${code}/earning`);
  const limit = work.value;
  const needs = list.filter((x) => x.work_hrs_week_during_study).map((x) => {
    const local = x.living_cost_year_local / (x.work_hrs_week_during_study * 52);
    return { code: x.code, name: x.name, currency: x.currency, local, inr: local * x.exchange_rate_to_inr };
  }).sort((a, b) => a.inr - b.inr);
  draw($("#body"), html`
    <div class="split">
      <section><dl class="facts">
        <div><dt>Limit during term</dt><dd>${limit === null ? "Permit needed" : `${number(limit, 1)} hours a week`}<small>${work.note} ${origin(work)}</small></dd></div>
        <div><dt>Work after a master's</dt><dd>${afterStudy.value === null ? "No fixed route" : `${afterStudy.value} months`}<small>${afterStudy.note} ${origin(afterStudy)}</small></dd></div>
      </dl></section>
      <form class="panel" id="pay"><h2>What would it cover?</h2>
        <div class="fields" style="margin:16px 0 22px"><label class="field"><span>Pay an hour, in ${c.currency}</span><input name="wage" type="number" min="0" step="any" required /></label><label class="field"><span>Hours a week</span><input name="hours" type="number" min="0" max="${limit ?? 40}" step="any" value="${limit ?? 0}" /></label></div>
        <div id="cover" aria-live="polite"><p class="quiet">Enter the hourly pay from a real job advert.</p></div></form>
    </div>
    <section><h2>Hourly pay that would cover living costs</h2><p class="quiet" style="margin:6px 0 20px">Working every permitted hour of the year, before tax. Compare it with real job adverts near your university. If they pay less, savings have to cover the rest.</p>${bars(needs.map((n) => ({ name: n.name, hot: n.code === code, value: (n.inr / needs.at(-1).inr) * 100, text: `${money(n.local, n.currency)}, ${rupees(n.inr)}` })))}</section>
    <section><h2 style="margin-bottom:14px">Ways students earn</h2><ul class="list">${options.map((o) => html`<li><div><h3>${o.title}</h3><p>${o.detail}</p><p><b>First step:</b> ${o.first}</p></div><span class="tag">${o.kind}</span></li>`)}</ul></section>`);
  $("#pay").addEventListener("submit", (e) => e.preventDefault());
  $("#pay").addEventListener("input", () => {
    const month = (Number($("[name=wage]").value) * Number($("[name=hours]").value) * 52) / 12;
    const living = c.living_cost_year_local / 12;
    const share = Math.round((month / living) * 100);
    draw($("#cover"), html`<p class="big-number">${money(month, c.currency)}</p><p style="margin:6px 0 18px">a month before tax, or ${rupees(month * c.exchange_rate_to_inr)}</p>${bars([{ name: "Share of living costs", value: share, text: `${share}%` }])}<p class="quiet" style="margin-top:14px">Against ${money(living, c.currency)} a month. Visa officers do not count this income as your funds.</p>`);
  });
}
countries().then((all) => {
  list = all;
  const start = all.some((c) => c.code === query("code")) ? query("code") : "usa";
  draw($("#country"), html`${all.map((c) => html`<option value="${c.code}" ${c.code === start ? "selected" : ""}>${c.name}</option>`)}`);
  $("#country").addEventListener("change", (e) => {
    history.replaceState(null, "", `?code=${e.target.value}`);
    load(e.target.value).catch((err) => failed($("#body"), err));
  });
  return load(start);
}).catch((err) => failed($("#body"), err));
