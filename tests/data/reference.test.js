const test = require("node:test");
const assert = require("node:assert/strict");
require("../helper");
const { getDB } = require("../../app/database/db");
const { readJson, parseCsv, courseId, loadReferenceData } = require("../../app/database/reference");

const db = getDB();
const count = (sql) => db.prepare(`SELECT COUNT(*) FROM ${sql}`).pluck().get();

test("the catalogue has the size the README states", () => {
  assert.equal(count("countries"), 13);
  assert.equal(count("courses"), 13720);
  assert.equal(count("universities"), 4596);
  assert.equal(count("scholarships"), 48);
  assert.equal(count("lenders"), 10);
});

test("a known programme carries the federal figures", () => {
  const row = db
    .prepare("SELECT c.*, u.name AS school FROM courses c JOIN universities u ON u.id = c.university_id WHERE c.id = ?")
    .get(courseId("211440", "1101"));
  assert.equal(row.school, "Carnegie Mellon University");
  assert.equal(row.graduates_count, 1085);
  assert.equal(row.median_starting_salary_local, 139825);
  assert.equal(row.median_salary_4yr_local, 193154);
});

test("no course points at a missing school and every slug is unique", () => {
  assert.equal(count("courses WHERE university_id NOT IN (SELECT id FROM universities)"), 0);
  assert.equal(db.prepare("SELECT COUNT(*) - COUNT(DISTINCT slug) FROM universities").pluck().get(), 0);
});

test("suppressed federal figures stay empty and never become zero", () => {
  assert.equal(count("courses WHERE median_starting_salary_local = 0 OR coa_total_local = 0"), 0);
  assert.ok(count("courses WHERE median_starting_salary_local IS NULL") > 0);
});

test("a programme is marked STEM or unknown, never 'not STEM'", () => {
  assert.equal(count("courses WHERE stem_designated = 0"), 0);
  assert.equal(count("courses WHERE stem_designated = 1 AND substr(cip_code, 1, 2) NOT IN ('14', '26', '27', '40')"), 0);
});

test("every country figure has a source or is called an estimate", () => {
  for (const c of readJson("countries.json").countries) {
    for (const [name, rule] of Object.entries(c.rules)) {
      const where = `${c.code} ${name}`;
      assert.ok(["official", "secondary", "estimate"].includes(rule.status), where);
      if (rule.status === "estimate") assert.ok(rule.note, `${where} needs a note`);
      else assert.match(rule.source, /^https:\/\//, where);
    }
    assert.ok(c.rules.living_year.value > 0, c.code);
  }
});

test("links in the reference files are secure web addresses", () => {
  const links = [
    ...readJson("scholarships.json").scholarships.map((s) => s.application_url),
    ...readJson("lenders.json").lenders.map((l) => l.apply_url),
    ...readJson("countries.json").countries.map((c) => c.visa_application_url),
  ];
  for (const link of links) assert.match(link, /^https:\/\/[\w.-]+\.\w+/);
});

test("the CSV reader handles quotes, commas and Windows line endings", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, ""y""",2\r\n'), [{ a: 'x, "y"', b: "2" }]);
});

test("loading twice changes nothing", () => {
  assert.equal(loadReferenceData(db), false);
  db.prepare("DELETE FROM app_meta").run();
  assert.equal(loadReferenceData(db), true);
  assert.equal(count("courses"), 13720);
});
