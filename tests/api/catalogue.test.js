const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser } = require("../helper");

test("the public catalogue", async (t) => {
  const web = browser(await startApp());

  await t.test("search finds a course by its university and subject together", async () => {
    const { data } = await web.get("/api/courses?search=computer%20carnegie");
    assert.ok(data.total > 0);
    assert.ok(data.courses.every((c) => /carnegie/i.test(c.university_name) && /computer/i.test(c.name)));
  });

  await t.test("a percent sign is searched for, not treated as a wildcard", async () => {
    assert.equal((await web.get("/api/courses?search=%25")).data.total, 0);
    assert.equal((await web.get("/api/universities?search=%25")).data.total, 0);
  });

  await t.test("courses sort by reported pay, with unknown pay last", async () => {
    const { data } = await web.get("/api/courses?sortBy=salary&limit=50");
    const pay = data.courses.map((c) => c.median_starting_salary_local);
    assert.deepEqual(pay, [...pay].sort((a, b) => b - a));
  });

  await t.test("odd page numbers and sort names are handled", async () => {
    for (const query of ["page=-3&limit=9999", "page=abc", "page=1.5", "sortBy=constructor", "sortBy=name;DROP"]) {
      const { status, data } = await web.get(`/api/universities?${query}`);
      assert.equal(status, 200, query);
      assert.ok(data.universities.length <= 50);
    }
  });

  await t.test("a university page lists its courses and its figures", async () => {
    const { data } = await web.get("/api/universities/carnegie-mellon-university");
    assert.equal(data.university.data_source, "college_scorecard");
    assert.ok(data.courses.length > 20);
    assert.ok(data.university.cost_year_inr > 1000000);
  });

  await t.test("country figures arrive with their sources", async () => {
    const { data } = await web.get("/api/countries/uk");
    assert.equal(data.country.rules.post_study_months.value, 18);
    assert.equal(data.country.rules.post_study_months.source, "https://www.gov.uk/graduate-visa");
    assert.ok(data.country.living_month_inr > 0);
  });

  await t.test("up to three countries can be compared", async () => {
    assert.equal((await web.get("/api/countries/compare?codes=uk,usa,germany,france")).data.countries.length, 3);
    assert.equal((await web.get("/api/countries/compare?codes=atlantis")).status, 400);
  });

  await t.test("scholarships filter by country", async () => {
    const { data } = await web.get("/api/scholarships?country=germany");
    assert.ok(data.total > 2);
    assert.ok(data.scholarships.every((s) => s.target_countries.split(",").includes("germany")));
  });

  await t.test("lender ranking needs an account and unknown addresses are 404", async () => {
    assert.equal((await web.get("/api/finance/lenders/rank")).status, 401);
    assert.equal((await web.get("/api/finance/lenders")).data.lenders.length, 10);
    for (const path of ["/api/nothing", "/api/courses/999", "/api/universities/nowhere", "/api/countries/zz"]) {
      assert.equal((await web.get(path)).status, 404, path);
    }
  });
});
