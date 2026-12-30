import { $, countries, day, draw, failed, html, money, number, origin } from "./core.js";

countries().then((list) => {
  $("#checked").textContent = `Read on ${day(list[0].rules_checked_on)}. Rules change, so open the source before you apply.`;
  const cell = (value, rule) => html`<td><b>${value}</b><br />${origin(rule)}<br /><small>${rule.note || ""}</small></td>`;
  draw($("#rules"), html`<table><thead><tr><th>Country</th><th>Living money for a year</th><th>Visa fee</th><th>Work in term</th><th>Stay after a master's</th></tr></thead><tbody>${list.map((c) => html`<tr><th scope="row"><a href="/country-detail?code=${c.code}">${c.name}</a></th>${cell(money(c.rules.living_year.value, c.currency), c.rules.living_year)}${cell(money(c.rules.visa_fee_local.value, c.currency), c.rules.visa_fee_local)}${cell(c.rules.work_hours.value === null ? "Permit needed" : `${number(c.rules.work_hours.value, 1)} hours`, c.rules.work_hours)}${cell(c.rules.post_study_months.value === null ? "No fixed route" : `${c.rules.post_study_months.value} months`, c.rules.post_study_months)}</tr>`)}</tbody></table>`);
  if (location.hash) $(location.hash)?.scrollIntoView();
}, (err) => failed($("#rules"), err));
