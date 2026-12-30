import { $, api, countries, day, draw, empty, failed, html, lakh, money, number, origin, post, query, run, rupees, toast, webLink } from "./core.js";
import { bars } from "./charts.js";
import { globeIn } from "./globe.js";
import { strip } from "./plots.js";

const code = query("code");
const fact = (name, value, rule) => html`<div><dt>${name}</dt><dd>${value}<small>${rule.note || ""} ${origin(rule)}</small></dd></div>`;
const row = (name, value) => value && html`<tr><th scope="row">${name}</th><td>${value}</td></tr>`;

async function load() {
  if (!code) return draw($("#body"), empty("Choose a country", "Open one from the list.", ["Countries", "/countries"]));
  const [{ country: c }, all] = await Promise.all([api(`/api/countries/${encodeURIComponent(code)}`), countries()]);
  const inr = (n) => n * c.exchange_rate_to_inr;
  document.title = `Studying in ${c.name} · Cairnway`;
  $("#title").textContent = c.name;
  $("#sub").textContent = `${c.currency} 1 = ₹${number(c.exchange_rate_to_inr, 2)}, rate of ${day(c.exchange_rate_updated_at)}. Rules checked on ${day(c.rules_checked_on)}.`;
  draw($("#acts"), html`<button class="btn line small" id="rates" type="button">Update the rate</button><a class="btn line small" href="/universities?country=${c.code}">Universities</a><a class="btn ink small" href="/earning?code=${c.code}">Part-time work</a>`);
  $("#rates").addEventListener("click", (e) => run(e.target, async () => {
    const { updated } = await post("/api/countries/refresh-rates");
    toast(updated ? "Exchange rates are up to date" : "The rate service did not answer. Showing the saved rate.", updated ? "good" : "bad");
    await load();
  }));
  const split = [["Shared rent", c.avg_rent_shared_1bhk], ["Groceries", c.avg_groceries_monthly], ["Transport", c.avg_transport_monthly], ["Phone and internet", c.avg_phone_internet_monthly]].filter(([, v]) => v);
  const top = Math.max(...split.map(([, v]) => v));
  const visa = webLink(c.visa_application_url);
  draw($("#body"), html`
    <div class="choose"><dl class="facts">
      ${fact("Living money for a year", lakh(inr(c.living_cost_year_local)), c.rules.living_year)}
      ${fact("Student visa fee", c.student_visa_fee_local === null ? "Not published" : rupees(inr(c.student_visa_fee_local)), c.rules.visa_fee_local)}
      ${fact("Work during term", c.work_hrs_week_during_study === null ? "Permit needed" : `${number(c.work_hrs_week_during_study, 1)} hours a week`, c.rules.work_hours)}
      ${fact("Stay after a master's", c.post_study_work_months === null ? "No fixed route" : `${c.post_study_work_months} months`, c.rules.post_study_months)}
    </dl><div id="globe"></div></div>
    <div class="split" style="margin-top:52px">
      <section><h2>Visa</h2><p style="margin:12px 0 18px;max-width:58ch">You would apply for the <b>${c.student_visa_name}</b>. ${c.post_study_work_name ? html`After your degree, the route to work is the <b>${c.post_study_work_name}</b>.` : ""} Rules change, so read the official page before you pay for anything.</p>${visa ? html`<a class="btn ink small" href="${visa}" target="_blank" rel="noreferrer">Official visa page</a>` : ""}</section>
      <section class="panel"><h2>A month of basics</h2><p class="quiet" style="margin:6px 0 18px">Our own planning estimate, before health cover and fun. <span class="origin estimate">Estimate</span></p>${bars(split.map(([name, v]) => ({ name, value: (v / top) * 100, text: `${money(v, c.currency)}, ${rupees(inr(v))}` })))}</section>
    </div>
    <section><h2>Among the 13 countries</h2><p class="quiet" style="margin:6px 0 24px">Each mark is a country. ${c.name} is the larger mark.</p><div class="strips">
      ${[["Living costs a month", (x) => (x.living_cost_year_local * x.exchange_rate_to_inr) / 12, rupees, true], ["Student visa fee", (x) => (x.student_visa_fee_local === null ? null : x.student_visa_fee_local * x.exchange_rate_to_inr), rupees, true], ["Work hours a week in term", (x) => x.work_hrs_week_during_study, (v) => number(v, 1)], ["Months to stay after a master's", (x) => x.post_study_work_months, (v) => number(v)]].map(([name, pick, format, less]) => html`<div><h3>${name}</h3>${strip(all.map((x) => ({ code: x.code, name: x.name, value: pick(x), href: `/country-detail?code=${x.code}` })), c.code, format, less)}</div>`)}</div></section>
    <section class="panel"><h2>If the rupee moves</h2><p class="quiet" style="margin:6px 0 10px">Your costs are in ${c.currency}, so a weaker rupee makes the same year dearer.</p><form id="fx"><label class="slide"><span>${c.currency} 1 costs <output></output></span><input type="range" min="-15" max="25" value="0" aria-label="Change in the exchange rate, in percent" /></label></form><p id="fx-out" aria-live="polite"></p></section>
    <section><h2 style="margin-bottom:10px">Settling in</h2><p class="quiet">General pointers, not checked against an official list. In an emergency call the number below, and confirm it when you land.</p><div class="scroll"><table><tbody>
      ${row("Emergency number", c.emergency_number)}${row("Police, not urgent", c.police_number !== c.emergency_number && c.police_number)}
      ${row("Indian embassy", webLink(c.indian_embassy_url) && html`<a href="${c.indian_embassy_url}" target="_blank" rel="noreferrer">${new URL(c.indian_embassy_url).hostname}</a>`)}
      ${row("Banks", c.recommended_banks)}${row("To open an account", c.banking_setup_docs)}${row("Sending money", c.remittance_services)}
      ${row("Phone networks", c.sim_card_providers)}${row("Transport passes", c.transport_passes)}${row("Groceries", c.grocery_stores)}
      ${row("Healthcare", c.healthcare_system_type)}${row("Tax filing date", c.tax_filing_deadline)}${row("Cities with many jobs", c.top_cities_for_jobs)}
    </tbody></table></div></section>`);
  globeIn($("#globe"), { names: [c], codes: [c.code] });
  const rupee = () => {
    const change = Number($("#fx input").value), now = inr(c.living_cost_year_local), then = now * (1 + change / 100);
    $("#fx output").textContent = `₹${number(c.exchange_rate_to_inr * (1 + change / 100), 2)}${change ? ` (${change > 0 ? "+" : "−"}${Math.abs(change)}%)` : ", as today"}`;
    draw($("#fx-out"), html`A year of living would cost <b>${lakh(then)}</b>${change ? `, ${lakh(Math.abs(then - now))} ${change > 0 ? "more" : "less"} than today` : ""}.`);
  };
  $("#fx").addEventListener("input", rupee);
  $("#fx").addEventListener("submit", (e) => e.preventDefault());
  rupee();
}
load().catch((err) => failed($("#body"), err));
