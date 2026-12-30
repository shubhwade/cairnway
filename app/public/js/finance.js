import { $, $$, api, confirmFirst, count, countries, day, dialog, draw, empty, failed, html, lakh, me, money, number, on, onSubmit, origin, post, rupees, run, toast, webLink } from "./core.js";
import { bars, lineChart, moveBars } from "./charts.js";
import { balances, monthly } from "./loan-math.js";
import { overpay, sensitivity } from "./odds.js";
import { swings } from "./plots.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
let list = [];

// ---- Loan cost ----
const calc = $("#calc");
const values = () => Object.fromEntries([...new FormData(calc)].map(([k, v]) => [k, Number(v)]));
let drawTimer;
function cost() {
  const { amt, rate, years, grace } = values();
  const principal = amt * 1e5;
  const x = monthly(principal, rate, years * 12, grace);
  $("#o-amt").textContent = lakh(principal);
  $("#o-rate").textContent = `${rate.toFixed(1)}%`;
  $("#o-years").textContent = `${years} year${years === 1 ? "" : "s"}`;
  $("#o-grace").textContent = grace;
  count($("#emi"), x.emi, rupees);
  const top = Math.max(principal, x.early, x.interest);
  const rows = [["You borrow", principal], ["Interest while you study", x.early, true], ["Interest while you repay", x.interest, true]].map(([name, v, hot]) => ({ name, hot, value: (v / top) * 100, text: lakh(v) }));
  if (!moveBars($("#parts"), rows)) draw($("#parts"), bars(rows));
  $("#salary").textContent = `For this to be a quarter of your pay, you would need to earn about ${lakh(x.emi * 48)} a year before tax.`;
  explore(principal, rate, years * 12, grace, x);
  clearTimeout(drawTimer);
  drawTimer = setTimeout(() => lineChart($("#chart"), {
    points: balances(principal, rate, years * 12, grace).map((p) => ({ x: p.month, y: p.owed })),
    label: `Balance over ${grace + years * 12} months. It peaks at ${lakh(x.owed)} and ends at zero.`,
    format: lakh, xLabel: (m) => (m % 12 ? `Month ${m}` : `Year ${m / 12}`), band: grace > 3 ? { to: grace, name: "Before repayment" } : null,
  }), 120);
}
const plus = (n) => `${n < 0 ? "−" : "+"}${rupees(Math.abs(n))}`;
const span = (n) => [[Math.floor(n / 12), "year"], [n % 12, "month"]].filter(([v]) => v).map(([v, unit]) => `${v} ${unit}${v === 1 ? "" : "s"}`).join(" and ");
let kept = null;
function explore(principal, rate, months, grace, x) {
  draw($("#swings"), swings(sensitivity(principal, rate, months, grace), plus));
  const extra = Number($("[name=extra]").value), gain = overpay(principal, rate, months, grace, extra);
  $("#o-extra").textContent = rupees(extra);
  $("#saved").textContent = extra ? `You would finish ${span(months - gain.months) || "no"} sooner and save ${lakh(gain.saved)} of interest. Ask the lender whether early payment is free.` : "Move the slider to see what it saves.";
  const total = x.early + x.interest;
  const mine = { principal, rate, months, emi: x.emi, total };
  draw($("#versus"), kept
    ? html`<table><thead><tr><td></td><th class="num">Kept</th><th class="num">Sliders</th></tr></thead><tbody>${[["Rate", (l) => `${l.rate.toFixed(1)}%`], ["Repaid over", (l) => `${l.months / 12} years`], ["A month", (l) => rupees(l.emi)], ["All interest", (l) => lakh(l.total)]].map(([name, f]) => html`<tr><th scope="row">${name}</th><td class="num">${f(kept)}</td><td class="num">${f(mine)}</td></tr>`)}</tbody></table><p style="margin:14px 0"><b>${Math.abs(total - kept.total) < 500 ? "Both cost the same interest." : `${total < kept.total ? "The sliders" : "The kept loan"} would cost ${lakh(Math.abs(total - kept.total))} less in interest.`}</b></p><button class="btn paper small" type="button" data-forget>Clear</button>`
    : html`<button class="btn paper small" type="button" data-keep-loan>Keep these terms</button>`);
  $("#versus").kept = mine;
  const rates = [8.5, 9.5, 10.5, 11.5, 12.5, 13.5], lengths = [5, 7, 10, 12, 15];
  const cells = lengths.map((n) => rates.map((r) => ({ n, r, ...monthly(principal, r, n * 12, grace) })));
  const interest = (c) => c.early + c.interest;
  const low = interest(cells[0][0]), high = interest(cells.at(-1).at(-1));
  draw($("#grid"), html`<table class="heat"><thead><tr><td></td>${rates.map((r) => html`<th scope="col">${r}%</th>`)}</tr></thead><tbody>${cells.map((row, i) => html`<tr><th scope="row">${lengths[i]} years</th>${row.map((c) => html`<td><button type="button" data-rate="${c.r}" data-years="${c.n}" aria-pressed="${Math.abs(c.r - rate) < 0.05 && c.n * 12 === months}" style="--n:${Math.round(((interest(c) - low) / (high - low || 1)) * 100)}"><b>${rupees(c.emi)}</b><small>${lakh(interest(c))} interest</small></button></td>`)}</tr>`)}</tbody></table>`);
}
on("click", "[data-keep-loan]", () => {
  kept = $("#versus").kept;
  cost();
});
on("click", "[data-forget]", () => {
  kept = null;
  cost();
});
on("click", "[data-rate]", (el) => {
  calc.elements.rate.value = el.dataset.rate;
  calc.elements.years.value = el.dataset.years;
  cost();
});
$("#over").addEventListener("input", cost);
$("#over").addEventListener("submit", (e) => e.preventDefault());
calc.addEventListener("input", cost);
calc.addEventListener("submit", (e) => e.preventDefault());
$("#limit").addEventListener("click", (e) => run(e.target, async () => {
  await api("/api/profile", { method: "PUT", body: { max_loan_lakhs: values().amt } });
  toast(`${lakh(values().amt * 1e5)} is now the largest loan in your plan`);
}));

// ---- Lenders ----
async function lenders() {
  const params = new URLSearchParams([...new FormData($("#filters"))].filter(([, v]) => v));
  const { lenders: found } = await api(`/api/finance/lenders?${params}`);
  $("#lender-count").textContent = `${found.length} lenders. Rates are planning estimates, not offers.`;
  draw($("#lenders"), found.length ? html`${found.map((l) => html`<li><div><h3><a href="${webLink(l.apply_url || l.website_url)}" target="_blank" rel="noreferrer">${l.name}</a></h3><p>${l.special_features}</p>${l.watch_out_for ? html`<p><b>Watch out:</b> ${l.watch_out_for}</p>` : ""}<p>Without collateral up to ${lakh(l.max_loan_lakhs_unsecured * 1e5)}, with collateral up to ${lakh(l.max_loan_lakhs_secured * 1e5)}. ${webLink(l.source) ? html`<a class="origin official" href="${l.source}" target="_blank" rel="noreferrer">Limits from the lender</a>` : html`<span class="origin estimate">Estimate</span>`}</p></div><div class="side-note">${number(l.rate_min, 2)}% to ${number(l.rate_max, 2)}%<small>${l.rate_type} rate, estimate</small><button class="btn line small" type="button" data-try="${l.rate_min}">Try this rate</button></div></li>`)}` : empty("No lender fits", "Try a smaller amount, or tick the box if you can pledge collateral."));
}
let lenderTimer;
$("#filters").addEventListener("input", () => {
  clearTimeout(lenderTimer);
  lenderTimer = setTimeout(() => lenders().catch((err) => failed($("#lenders"), err)), 250);
});
$("#filters").addEventListener("submit", (e) => e.preventDefault());
on("click", "[data-try]", (el) => {
  calc.elements.rate.value = el.dataset.try;
  const amount = Number($("[name=loanAmountLakhs]").value);
  if (amount) calc.elements.amt.value = amount;
  cost();
  tab("cost");
});

// ---- Living costs ----
const country = (code) => list.find((c) => c.code === code);
const showCurrency = () => {
  $("#plan-currency").textContent = country($("[name=countryCode]").value)?.currency || "";
};
$("#plan").addEventListener("change", showCurrency);
onSubmit("#plan", async (input) => {
  const { plan } = await post("/api/finance/budget-plan", input);
  const short = plan.net < 0;
  draw($("#plan-out"), html`<p>${short ? "You would need" : "You would have left over"}</p><strong class="big-number">${lakh(Math.abs(plan.total_inr))}</strong><p style="margin:8px 0 22px">for ${plan.months} months, or ${money(Math.abs(plan.total_local), plan.currency)}</p>
    <table><tbody><tr><th scope="row">Living costs a month</th><td class="num">${money(plan.expense, plan.currency)}</td></tr><tr><th scope="row">Part-time income</th><td class="num">${money(plan.income, plan.currency)}</td></tr><tr><th scope="row">${short ? "Short each month" : "Left each month"}</th><td class="num"><b>${money(Math.abs(plan.net), plan.currency)}</b></td></tr></tbody></table>
    <p class="quiet" style="margin-top:16px">Tuition is not included. ${plan.basis.note || ""} ${origin(plan.basis)}</p>`);
  // The same months everywhere, so one choice can be read against the rest.
  const all = list.map((c) => ({ code: c.code, name: c.name, cost: ((c.living_cost_year_local * c.exchange_rate_to_inr) / 12) * plan.months })).sort((a, b) => a.cost - b.cost);
  draw($("#everywhere"), html`<h2>The same ${plan.months} months in every country</h2><p class="quiet" style="margin:6px 0 20px">Living costs only, before any income.</p>${bars(all.map((c) => ({ name: c.name, hot: c.code === plan.country, value: (c.cost / all.at(-1).cost) * 100, text: lakh(c.cost) })))}`);
});

// ---- My loans ----
const signIn = (text) => empty("Sign in first", text, ["Sign in", `/login?next=${encodeURIComponent(`/finance${location.hash}`)}`]);
async function loans() {
  if (!(await me())) return draw($("#loans"), signIn("Your loans are kept in your account."));
  const { loans: mine } = await api("/api/loans");
  return draw($("#loans"), mine.length ? html`${mine.map((l) => {
    const done = (l.principal_repaid / l.principal_inr) * 100;
    return html`<article class="panel" style="margin-bottom:20px" data-loan="${l.id}"><div class="title"><h3>${l.lender_name}</h3><span class="tag ${l.status === "closed" ? "done" : ""}">${l.status === "closed" ? "Repaid" : "Repaying"}</span></div>
      ${bars([{ name: `${lakh(l.remaining_principal)} left of ${lakh(l.principal_inr)}`, value: done, text: `${Math.floor(done)}% repaid` }])}
      <p style="margin:16px 0">${rupees(l.emi_amount_monthly)} a month at ${number(l.interest_rate, 2)}%. Paid so far: ${rupees(l.total_paid_so_far)}, of which ${rupees(l.interest_paid_so_far)} was interest.${l.last_payment_date ? ` Last payment ${day(l.last_payment_date)}.` : ""}</p>
      <div class="acts">${l.status === "closed" ? "" : html`<button class="btn ink small" type="button" data-pay="${Math.round(l.emi_amount_monthly)}">Record a payment</button>`}<button class="btn line small" type="button" data-schedule>Payment schedule</button><button class="btn line small" type="button" data-drop>Remove</button></div></article>`;
  })}` : empty("No loans yet", "Add one when it is approved, then record each payment."));
}
const loanId = (el) => el.closest("[data-loan]").dataset.loan;
$("#new-loan").addEventListener("click", () => dialog("Add a loan", html`<form id="loan" class="stack"><label class="field"><span>Lender</span><input name="lender_name" maxlength="120" required /></label><div class="fields"><label class="field"><span>Amount when repayment starts, ₹</span><input name="principal_inr" type="number" min="1" step="1" required /><small>Include interest added while you studied.</small></label><label class="field"><span>Interest rate, %</span><input name="interest_rate" type="number" min="0" max="50" step="any" required /></label><label class="field"><span>Months to repay</span><input name="tenure_months" type="number" min="1" max="480" value="120" required /></label></div><button class="btn ink" type="submit">Add loan</button></form>`));
onSubmit("#loan", async (input, form) => {
  await post("/api/loans", input);
  form.closest("dialog").close();
  toast("Loan added");
  await loans();
});
on("click", "[data-pay]", (el) => dialog("Record a payment", html`<form id="payment" class="stack" data-id="${loanId(el)}"><div class="fields"><label class="field"><span>Amount, ₹</span><input name="amount" type="number" min="1" step="any" value="${el.dataset.pay}" required /></label><label class="field"><span>Date</span><input name="paid_date" type="date" required /></label></div><p class="quiet">Interest for one month is taken first. The rest lowers what you owe.</p><button class="btn ink" type="submit">Save payment</button></form>`));
onSubmit("#payment", async (input, form) => {
  const { loan } = await post(`/api/loans/${form.dataset.id}/payment`, input);
  form.closest("dialog").close();
  toast(loan.status === "closed" ? "Paid off. Well done." : `Saved. ${lakh(loan.remaining_principal)} left.`);
  await loans();
});
on("click", "[data-schedule]", (el) => run(el, async () => {
  const { schedule } = await api(`/api/loans/${loanId(el)}/schedule`);
  dialog("Payment schedule", html`<p class="quiet">If every payment is made on time.</p><div class="scroll"><table><thead><tr><th>Month</th><th class="num">Payment</th><th class="num">Interest</th><th class="num">Loan</th><th class="num">Left</th></tr></thead><tbody>${schedule.map((r) => html`<tr><td>${r.month}</td><td class="num">${rupees(r.emi)}</td><td class="num">${rupees(r.interestPart)}</td><td class="num">${rupees(r.principalPart)}</td><td class="num">${rupees(r.remaining)}</td></tr>`)}</tbody></table></div>`);
}));
on("click", "[data-drop]", async (el) => {
  const id = loanId(el);
  if (!(await confirmFirst("Remove this loan?", "Its payment history goes too.", "Remove loan"))) return;
  run(el, async () => {
    await api(`/api/loans/${id}`, { method: "DELETE" });
    await loans();
  });
});

// ---- My months ----
const MONEY_IN = { part_time_income: "Part-time job", ta_ra_stipend: "Stipend", freelance_income: "Freelance", other_income: "Other income" };
const MONEY_OUT = { rent: "Rent", groceries: "Groceries", dining_out: "Eating out", transport: "Transport", utilities: "Utilities", phone_internet: "Phone and internet", health_insurance: "Health insurance", medical_expenses: "Medical", entertainment: "Entertainment", clothing: "Clothing", books: "Books", travel_within_country: "Travel", travel_to_india: "Travel to India", remittance_to_india: "Sent to India", university_fees: "University fees", miscellaneous: "Other" };
let logs = [];
async function months() {
  if (!(await me())) return draw($("#months"), signIn("Your monthly budgets are kept in your account."));
  const [reply, { insights }] = await Promise.all([api("/api/budget"), api("/api/budget/insights")]);
  ({ logs } = reply);
  const spent = Object.entries(MONEY_OUT).map(([key, name]) => ({ name, sum: logs.reduce((sum, l) => sum + (l[key] || 0) * l.exchange_rate_used, 0) })).filter((r) => r.sum).sort((a, b) => b.sum - a.sum);
  const whole = spent.reduce((sum, r) => sum + r.sum, 0);
  draw($("#insights"), logs.length ? html`<div class="split" style="margin-bottom:36px"><section><h3 style="margin-bottom:16px">Where the money went</h3>${spent.length ? bars(spent.slice(0, 6).map((r, i) => ({ name: r.name, hot: !i, value: (r.sum / spent[0].sum) * 100, text: `${lakh(r.sum)}, ${Math.round((r.sum / whole) * 100)}%` }))) : html`<p>No spending entered yet.</p>`}</section>${insights.length ? html`<section class="panel"><ul class="prose">${insights.map((i) => html`<li>${i}</li>`)}</ul></section>` : ""}</div>` : html``);
  return draw($("#months"), logs.length ? html`<div class="scroll"><table><thead><tr><th>Month</th><th class="num">In</th><th class="num">Out</th><th class="num">Kept</th><th class="num">Kept, ₹</th><td></td></tr></thead><tbody>${logs.map((l, i) => html`<tr><th scope="row">${MONTHS[l.month - 1]} ${l.year}</th><td class="num">${money(l.total_income, l.currency)}</td><td class="num">${money(l.total_expense, l.currency)}</td><td class="num"><b>${money(l.net_savings, l.currency)}</b></td><td class="num">${rupees(l.net_savings * l.exchange_rate_used)}</td><td><div class="acts"><button class="btn line small" type="button" data-edit="${i}">Edit</button><button class="btn line small" type="button" data-erase="${l.year}/${l.month}">Delete</button></div></td></tr>`)}</tbody></table></div>` : empty("No months yet", "Add last month to see where the money went."));
}
function monthForm(log) {
  const now = new Date();
  const field = ([name, label]) => html`<label class="field"><span>${label}</span><input name="${name}" type="number" min="0" step="any" value="${log?.[name] || ""}" /></label>`;
  dialog(log ? `${MONTHS[log.month - 1]} ${log.year}` : "Add a month", html`<form id="month" class="stack"><div class="fields"><label class="field"><span>Month</span><select name="month">${MONTHS.map((m, i) => html`<option value="${i + 1}" ${(log?.month || now.getMonth() + 1) === i + 1 ? "selected" : ""}>${m}</option>`)}</select></label><label class="field"><span>Year</span><input name="year" type="number" min="2000" max="2100" value="${log?.year || now.getFullYear()}" required /></label><label class="field"><span>Country</span><select name="country_code"><option value="">India (₹)</option>${list.map((c) => html`<option value="${c.code}" ${log?.country_code === c.code ? "selected" : ""}>${c.name} (${c.currency})</option>`)}</select></label></div><h3>Money in</h3><div class="fields">${Object.entries(MONEY_IN).map(field)}</div><h3>Money out</h3><div class="fields">${Object.entries(MONEY_OUT).map(field)}</div><label class="field"><span>Note</span><input name="notes" maxlength="500" value="${log?.notes || ""}" /></label><button class="btn ink" type="submit">Save month</button></form>`);
}
$("#new-month").addEventListener("click", () => monthForm());
on("click", "#months [data-edit]", (el) => monthForm(logs[el.dataset.edit]));
on("click", "[data-erase]", async (el) => {
  if (!(await confirmFirst("Delete this month?", "Its amounts cannot be brought back.", "Delete month"))) return;
  run(el, async () => {
    await api(`/api/budget/${el.dataset.erase}`, { method: "DELETE" });
    await months();
  });
});
onSubmit("#month", async (input, form) => {
  await post("/api/budget", input);
  form.closest("dialog").close();
  toast("Month saved");
  await months();
});

// ---- Tabs ----
const open = { cost, lenders, living: showCurrency, loans, months };
async function tab(name) {
  if (!open[name]) name = "cost";
  for (const b of $$("[data-tab]")) b.setAttribute("aria-selected", b.dataset.tab === name);
  for (const p of $$("[data-panel]")) p.hidden = p.dataset.panel !== name;
  history.replaceState(null, "", `#${name}`);
  try {
    await open[name]();
  } catch (err) {
    failed($(`#${name}`) || $(`[data-panel=${name}]`), err);
  }
}
on("click", "[data-tab]", (el) => tab(el.dataset.tab));
countries().catch(() => []).then((all) => {
  list = all;
  const options = html`${all.map((c) => html`<option value="${c.code}">${c.name}</option>`)}`;
  $("#filters [name=country]").insertAdjacentHTML("beforeend", String(options));
  draw($("[name=countryCode]"), options);
  tab(location.hash.slice(1));
});
