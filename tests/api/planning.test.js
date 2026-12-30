const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, signUp } = require("../helper");
const { courseId } = require("../../app/database/reference");

const CMU = courseId("211440", "1101");

test("a student's plan", async (t) => {
  const base = await startApp();
  const asha = await signUp(base);
  const ravi = await signUp(base, "ravi@example.com", "Ravi Example");

  await t.test("the profile saves, scores and explains bad values", async () => {
    const { data } = await asha.put("/api/profile", {
      bachelors_gpa: 8.6, bachelors_gpa_scale: 10, gre_total: 322, ielts_overall: 7.5, target_degree: "MS",
      target_countries: "usa,uk", savings_lakhs: 20, max_loan_lakhs: 40, user_id: 1, overall_profile_score: 100,
    });
    assert.equal(data.profile.gre_total, 322);
    assert.equal(data.profile.overall_profile_score, data.scores.overall);
    assert.notEqual(data.scores.overall, 100);
    assert.match((await asha.put("/api/profile", { gre_total: 999 })).data.error, /between 260 and 340/);
    assert.match((await asha.put("/api/profile", { bachelors_gpa: 8, bachelors_gpa_scale: 4 })).data.error, /higher than its scale/);
  });

  await t.test("completeness counts a zero as an answer", async () => {
    const before = (await asha.get("/api/profile/completeness")).data;
    assert.ok(before.missing.includes("Projects"));
    await asha.put("/api/profile", { projects_count: 0 });
    assert.ok(!(await asha.get("/api/profile/completeness")).data.missing.includes("Projects"));
  });

  await t.test("an estimate shows its steps and is stored", async () => {
    const { data } = await asha.post("/api/predictions", { courseId: CMU });
    const p = data.prediction;
    assert.ok(p.probability > 0 && p.probability < 1);
    assert.ok(p.steps.length >= 3);
    assert.equal(p.writtenBy, "rules");
    assert.equal(p.funding.years, 2);
    assert.equal((await asha.get("/api/predictions")).data.predictions[0].course_id, CMU);
    assert.equal((await ravi.get(`/api/predictions/${p.id}`)).status, 404);
  });

  await t.test("a list of courses is grouped and announced", async () => {
    const { data } = await asha.post("/api/predictions/shortlist", { courseIds: [CMU, CMU, "x"] });
    assert.equal(Object.values(data.results).flat().length, 1);
    assert.equal((await asha.get("/api/notifications")).data.unread, 1);
    await asha.post("/api/notifications/mark-all-read");
    assert.equal((await asha.get("/api/notifications")).data.unread, 0);
  });

  await t.test("the shortlist keeps known columns and drops unsafe links", async () => {
    const state = { Researching: [{ id: 1, title: "CMU", website: "javascript:alert(1)" }], Extra: [{ id: 2 }] };
    await asha.post("/api/shortlist/save", { state });
    const { kanban_state: saved } = (await asha.get("/api/shortlist")).data;
    assert.equal(saved.Researching[0].title, "CMU");
    assert.equal(saved.Researching[0].website, "");
    assert.equal(saved.Extra, undefined);
    assert.equal((await ravi.get("/api/shortlist")).data.kanban_state, null);
  });

  await t.test("a course outcome is always unverified, one per person", async () => {
    await asha.post(`/api/courses/${CMU}/crowdsource`, { result: "admit", gpa_forty: 3.4, verified: 1 });
    await asha.post(`/api/courses/${CMU}/crowdsource`, { result: "reject", gpa_forty: 3.4 });
    const { dataPoints } = (await ravi.get(`/api/courses/${CMU}/crowdsourced`)).data;
    assert.deepEqual(dataPoints.map((d) => [d.result, d.verified]), [["reject", 0]]);
    assert.equal((await asha.post(`/api/courses/${CMU}/crowdsource`, { result: "maybe" })).status, 400);
  });

  await t.test("saving is a switch for courses, universities and scholarships", async () => {
    const scholarship = (await asha.get("/api/scholarships/matched")).data.matched[0].id;
    for (const path of [`/api/courses/${CMU}/save`, "/api/universities/carnegie-mellon-university/save", `/api/scholarships/${scholarship}/save`]) {
      assert.equal((await asha.post(path)).data.saved, true, path);
      assert.equal((await asha.post(path)).data.saved, false, path);
    }
  });
});
