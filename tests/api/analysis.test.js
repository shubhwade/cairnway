const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser, signUp } = require("../helper");
const { estimateAdmission } = require("../../app/lib/admitEstimate");

test("the figures behind the analysis panels", async (t) => {
  const base = await startApp();
  const guest = browser(base);
  const ID = 2114401101;

  await t.test("pay ranges are in order and need five reports", async () => {
    const { fields } = (await guest.get("/api/courses/fields")).data;
    assert.ok(fields.length > 100);
    for (const f of fields) assert.ok(f.reporting >= 5 && f.low <= f.q1 && f.q1 <= f.median && f.median <= f.q3 && f.q3 <= f.high, f.name);
  });

  await t.test("a course is compared with its own field only", async () => {
    const { peers } = (await guest.get(`/api/courses/${ID}/peers`)).data;
    assert.ok(peers.length > 20 && peers.some((p) => p.id === ID));
    assert.equal(new Set(peers.map((p) => p.id)).size, peers.length);
    assert.equal((await guest.get("/api/courses/999/peers")).status, 404);
  });

  await t.test("the university plot leaves out missing figures", async () => {
    const { points } = (await guest.get("/api/universities/map")).data;
    assert.ok(points.length > 1000 && points.every((p) => p.rate > 0 && p.rate <= 1 && p.cost > 0));
  });

  await t.test("the page's estimate code is the server's", async () => {
    const { data, headers } = await guest.get("/js/admit-math.js");
    assert.match(headers.get("content-type"), /javascript/);
    const page = await import(`data:text/javascript,${encodeURIComponent(data)}`);
    const profile = { bachelors_gpa: 8.6, bachelors_gpa_scale: 10, gre_total: 322, ielts_overall: 7.5, research_papers: 1 };
    for (const rate of [0.05, 0.3, 0.9, null]) assert.deepEqual(page.estimateAdmission(profile, { undergrad_admission_rate: rate }), estimateAdmission(profile, { undergrad_admission_rate: rate }));
  });

  await t.test("the sliders start from the saved estimate and save nothing", async () => {
    assert.equal((await guest.get(`/api/predictions/basis?courses=${ID}`)).status, 401);
    const asha = await signUp(base);
    await asha.put("/api/profile", { bachelors_gpa: 8.6, bachelors_gpa_scale: 10, gre_total: 322 });
    const saved = (await asha.post("/api/predictions/shortlist", { courseIds: [ID] })).data.results;
    const [estimate] = Object.values(saved).flat();
    const basis = (await asha.get(`/api/predictions/basis?courses=${ID},abc,-4,999`)).data;
    assert.equal(basis.courses.length, 1);
    const [c] = basis.courses;
    assert.equal(estimateAdmission(basis.profile, { undergrad_admission_rate: c.rate }, { resumeScore: basis.resumeScore, outcomes: c.outcomes }).probability, estimate.probability);
    assert.equal((await asha.get("/api/predictions")).data.predictions.length, 1);
  });
});
