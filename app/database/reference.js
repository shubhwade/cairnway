/**
 * Loads the committed reference files in ./data into SQLite.
 *
 * The files are the single source of truth for everything that is not a
 * person's own data. They are loaded when the database is new, and again
 * whenever their contents change. Ids are derived from stable keys (a school's
 * federal UNITID, a hash of country and name), so links and saved items keep
 * working after a data refresh.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "data");
const FILES = [
  "countries.json", "exchange_rates.json", "lenders.json", "scholarships.json",
  "us_universities.csv", "us_programs.csv", "us_fields.csv", "universities.csv", "us_source.json",
];

// Two-digit CIP series where every programme is a STEM field for the OPT
// extension. Anything else is left unknown, never marked "not STEM".
const STEM_SERIES = new Set(["14", "26", "27", "40"]);

function slugify(input) {
  return String(input || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows;
  return body
    .filter((r) => r.length === head.length)
    .map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const read = (name) => fs.readFileSync(path.join(DATA_DIR, name), "utf8");
const readCsv = (name) => parseCsv(read(name));
const readJson = (name) => JSON.parse(read(name));
const num = (value) => (value === "" || value === undefined || value === null ? null : Number(value));

/** A stable positive id outside the range of federal school ids. */
function hashId(key) {
  return 2 ** 32 + crypto.createHash("sha256").update(key).digest().readUInt32BE(0);
}

function courseId(unitid, cip4) {
  return Number(unitid) * 10000 + Number(cip4);
}

function fingerprint() {
  const hash = crypto.createHash("sha256");
  for (const name of FILES) hash.update(read(name));
  hash.update(fs.readFileSync(__filename));
  return hash.digest("hex");
}

function upsert(db, table, columns, key = "id") {
  const updates = columns.filter((c) => c !== key).map((c) => `${c}=excluded.${c}`);
  return db.prepare(
    `INSERT INTO ${table} (${columns.join(",")}) VALUES (${columns.map((c) => `@${c}`).join(",")})
     ON CONFLICT(${key}) DO UPDATE SET ${updates.join(",")}`,
  );
}

function loadCountries(db, rates) {
  const { checked_on: checkedOn, countries } = readJson("countries.json");
  const columns = [
    "id", "code", "name", "continent", "currency", "currency_symbol", "flag_emoji",
    "exchange_rate_to_inr", "exchange_rate_updated_at",
    "student_visa_name", "visa_application_url", "post_study_work_name",
    "student_visa_fee_local", "work_hrs_week_during_study", "post_study_work_months", "living_cost_year_local",
    "rules", "rules_checked_on",
    "avg_rent_shared_1bhk", "avg_groceries_monthly", "avg_transport_monthly", "avg_phone_internet_monthly",
    "top_cities_for_jobs", "healthcare_system_type", "recommended_banks", "banking_setup_docs",
    "remittance_services", "tax_filing_deadline", "sim_card_providers", "transport_passes",
    "grocery_stores", "indian_embassy_url", "emergency_number", "police_number",
  ];
  const insert = upsert(db, "countries", columns);
  const ids = {};
  countries.forEach((c, index) => {
    ids[c.code] = index + 1;
    const { rules, budget_split_estimate: split, ...rest } = c;
    const row = Object.fromEntries(columns.map((k) => [k, rest[k] ?? split[k] ?? null]));
    insert.run({
      ...row,
      id: index + 1,
      exchange_rate_to_inr: rates.rate_to_inr[c.currency],
      exchange_rate_updated_at: rates.date,
      student_visa_fee_local: rules.visa_fee_local.value,
      work_hrs_week_during_study: rules.work_hours.value,
      post_study_work_months: rules.post_study_months.value,
      living_cost_year_local: rules.living_year.value,
      rules: JSON.stringify(rules),
      rules_checked_on: checkedOn,
    });
  });
  return ids;
}

function loadUniversities(db, countryIds, usdToInr) {
  const columns = [
    "id", "country_id", "name", "slug", "city", "state_province", "website", "college_scorecard_id",
    "university_type", "undergrad_students", "grad_students", "total_students",
    "undergrad_admission_rate", "undergrad_tuition_local", "living_cost_local", "data_source",
  ];
  const insert = upsert(db, "universities", columns);
  const slugs = new Set();
  const uniqueSlug = (name, suffix) => {
    const base = slugify(name) || suffix;
    const slug = slugs.has(base) ? `${base}-${suffix}` : base;
    slugs.add(slug);
    return slug;
  };

  const schools = new Map();
  for (const r of readCsv("us_universities.csv")) {
    const school = {
      id: Number(r.unitid),
      country_id: countryIds.usa,
      name: r.name,
      slug: uniqueSlug(r.name, slugify(`${r.city}-${r.state}`) || r.unitid),
      city: r.city,
      state_province: r.state,
      website: r.website,
      college_scorecard_id: Number(r.unitid),
      university_type: r.control,
      undergrad_students: num(r.undergraduates),
      grad_students: num(r.graduates),
      total_students: (num(r.undergraduates) || 0) + (num(r.graduates) || 0),
      undergrad_admission_rate: num(r.undergrad_admission_rate),
      undergrad_tuition_local: num(r.undergrad_tuition_usd),
      living_cost_local: num(r.living_cost_usd),
      data_source: "college_scorecard",
    };
    insert.run(school);
    schools.set(r.unitid, school);
  }

  for (const r of readCsv("universities.csv")) {
    insert.run({
      ...Object.fromEntries(columns.map((c) => [c, null])),
      id: hashId(`${r.country}|${slugify(r.name)}`),
      country_id: countryIds[r.country],
      name: r.name,
      slug: uniqueSlug(r.name, r.country),
      city: r.region,
      state_province: "",
      website: r.website,
      data_source: "hipo_directory",
    });
  }
  loadCourses(db, schools, usdToInr);
}

function loadCourses(db, schools, usdToInr) {
  const columns = [
    "id", "university_id", "name", "slug", "degree", "cip_code", "graduates_count",
    "tuition_per_year", "coa_tuition_local", "coa_living_local", "coa_total_local", "coa_total_inr",
    "median_starting_salary_local", "median_salary_4yr_local", "stem_designated", "data_source",
    // No requirement is published nationally, so none is claimed.
    "gre_required", "ielts_required", "toefl_required",
  ];
  const insert = upsert(db, "courses", columns);
  const titles = new Map(readCsv("us_fields.csv").map((f) => [f.cip4, f.title.replace(/\.$/, "")]));
  for (const r of readCsv("us_programs.csv")) {
    const school = schools.get(r.unitid);
    if (!school) continue;
    const tuition = school.undergrad_tuition_local;
    const living = school.living_cost_local;
    const total = tuition && living ? tuition + living : null;
    insert.run({
      id: courseId(r.unitid, r.cip4),
      university_id: school.id,
      name: titles.get(r.cip4) || `Programme ${r.cip4}`,
      slug: `${slugify(titles.get(r.cip4))}-${r.cip4}`,
      degree: "Master's",
      cip_code: `${r.cip4.slice(0, 2)}.${r.cip4.slice(2)}`,
      graduates_count: num(r.graduates),
      tuition_per_year: tuition,
      coa_tuition_local: tuition,
      coa_living_local: living,
      coa_total_local: total,
      coa_total_inr: total ? Math.round(total * usdToInr) : null,
      median_starting_salary_local: num(r.earnings_1yr_usd),
      median_salary_4yr_local: num(r.earnings_4yr_usd),
      stem_designated: STEM_SERIES.has(r.cip4.slice(0, 2)) ? 1 : null,
      data_source: "college_scorecard",
      gre_required: null,
      ielts_required: null,
      toefl_required: null,
    });
  }
}

function loadSimple(db) {
  const lenders = readJson("lenders.json").lenders.map((l, i) => ({ id: i + 1, ...l }));
  const insertLender = upsert(db, "lenders", Object.keys(lenders[0]));
  lenders.forEach((l) => insertLender.run(l));

  const { scholarships } = readJson("scholarships.json");
  const rows = scholarships.map((s) => ({ id: hashId(`scholarship|${s.slug}`), target_nationalities: "IN", is_active: 1, ...s }));
  const insertScholarship = upsert(db, "scholarships", Object.keys(rows[0]));
  rows.forEach((s) => insertScholarship.run(s));
}

function loadReferenceData(db) {
  const wanted = fingerprint();
  const current = db.prepare("SELECT value FROM app_meta WHERE key = 'reference'").pluck();
  if (current.get() === wanted) return false;

  db.transaction(() => {
    if (current.get() === wanted) return;
    const rates = readJson("exchange_rates.json");
    // Slugs are recomputed below, so free the old ones first.
    db.prepare("UPDATE universities SET slug = 'old-' || id").run();
    const countryIds = loadCountries(db, rates);
    loadUniversities(db, countryIds, rates.rate_to_inr.USD);
    loadSimple(db);
    db.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('reference', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run(wanted);
  }).immediate();
  return true;
}

module.exports = { loadReferenceData, parseCsv, slugify, hashId, courseId, readJson, STEM_SERIES };
