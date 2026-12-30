import { html } from "./core.js";

const n = (name, label, min, max, step = 1, help = "") => ({ name, label, type: "number", min, max, step, help });
const t = (name, label, help = "") => ({ name, label, type: "text", help });
const s = (name, label, options) => ({ name, label, type: "select", options });

/** Every profile question, once. The profile page and the setup steps both use this list. */
export const GROUPS = [
  { id: "academics", title: "Academics", lead: "Start with your bachelor's degree. The rest can wait.", fields: [
    t("bachelors_university", "University"),
    t("bachelors_field", "Field of study"),
    n("bachelors_gpa", "GPA or percentage", 0, 100, 0.01),
    s("bachelors_gpa_scale", "Out of", [["10", "10"], ["4", "4"], ["100", "100 (percentage)"]]),
    n("bachelors_graduation_year", "Graduation year", 1990, 2040),
    n("tenth_percent", "10th marks", 0, 100, 0.01, "Percentage, or a grade out of 10"),
    n("twelfth_percent", "12th marks", 0, 100, 0.01, "Percentage, or a grade out of 10"),
    s("twelfth_stream", "12th stream", [["science", "Science"], ["commerce", "Commerce"], ["arts", "Arts"]]),
  ] },
  { id: "tests", title: "Tests", lead: "Leave out any test you have not taken.", fields: [
    n("ielts_overall", "IELTS overall", 0, 9, 0.5), n("toefl_total", "TOEFL total", 0, 120), n("duolingo_score", "Duolingo", 10, 160, 5),
    n("gre_total", "GRE total", 260, 340), n("gre_verbal", "GRE verbal", 130, 170), n("gre_quant", "GRE quant", 130, 170),
    n("gmat_total", "GMAT total", 200, 805), n("gmat_verbal", "GMAT verbal", 6, 90), n("gmat_quant", "GMAT quant", 6, 90),
  ] },
  { id: "work", title: "Work and projects", lead: "Enter 0 if you have none. That counts as an answer.", fields: [
    n("total_work_exp_months", "Work experience, in months", 0, 600), t("current_role", "Current role"), t("current_employer", "Employer"),
    n("projects_count", "Projects", 0, 100), n("research_papers", "Research papers", 0, 50), n("open_source_contribs", "Open source contributions", 0, 1000),
    t("github_url", "GitHub address"),
    { name: "awards_and_honors", label: "Awards and honours", type: "area" },
  ] },
  { id: "targets", title: "Where and what", lead: "These choices filter scholarships and lenders for you.", fields: [
    s("target_degree", "Degree", [["MS", "MS"], ["MEng", "MEng"], ["MBA", "MBA"], ["MA", "MA"], ["PhD", "PhD"], ["Bachelors", "Bachelor's"]]),
    n("target_year", "Start year", 2024, 2040), t("target_fields", "Fields", "For example: data science, robotics"),
    { name: "target_countries", label: "Countries", type: "countries" },
  ] },
  { id: "money", title: "Money", lead: "Used to compare what you can fund with what a course costs. Nobody else sees it.", fields: [
    n("family_income_lpa", "Family income, ₹ lakh a year", 0, 5000, 0.1), n("savings_lakhs", "Savings, ₹ lakh", 0, 5000, 0.1),
    n("max_loan_lakhs", "Largest loan you would take, ₹ lakh", 0, 500, 0.5), n("budget_total_lakhs", "Total budget, ₹ lakh", 0, 5000, 0.5),
    n("property_value_lakhs", "Property you could pledge, ₹ lakh", 0, 10000, 1), n("cibil_score", "CIBIL score", 300, 900),
    n("existing_emis_monthly", "Loan payments you already make, ₹ a month", 0, 1000000, 1),
  ] },
];

export function control(field, value, countries) {
  const { name, label, type, help } = field;
  if (type === "countries") {
    const chosen = String(value || "").toLowerCase().split(",").map((c) => c.trim());
    return html`<fieldset class="picks wide" data-list="${name}"><legend>${label}</legend>${countries.map((c) => html`<label><input type="checkbox" value="${c.code}" ${chosen.includes(c.code) ? "checked" : ""} />${c.name}</label>`)}</fieldset>`;
  }
  const shown = value ?? "";
  const input = {
    select: () => html`<select name="${name}">${name === "bachelors_gpa_scale" ? "" : html`<option value="">Choose</option>`}${field.options.map(([v, text]) => html`<option value="${v}" ${String(shown) === v ? "selected" : ""}>${text}</option>`)}</select>`,
    area: () => html`<textarea name="${name}" maxlength="1000">${shown}</textarea>`,
    number: () => html`<input name="${name}" type="number" inputmode="decimal" min="${field.min}" max="${field.max}" step="${field.step === 1 ? 1 : "any"}" value="${shown}" />`,
    text: () => html`<input name="${name}" type="text" maxlength="300" value="${shown}" />`,
  }[type]();
  return html`<label class="field ${type === "area" ? "wide" : ""}"><span>${label}</span>${input}${help ? html`<small>${help}</small>` : ""}</label>`;
}

/** Reads a form drawn by control(), including the country buttons. */
export function answers(form) {
  const values = Object.fromEntries(new FormData(form));
  for (const set of form.querySelectorAll("[data-list]")) values[set.dataset.list] = [...set.querySelectorAll(":checked")].map((i) => i.value).join(",");
  return values;
}
