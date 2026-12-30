const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser, signUp, PASSWORD } = require("../helper");
const { startFakeRedis } = require("../fake-redis");
const { courseId } = require("../../app/database/reference");
const { getDB, USER_TABLES } = require("../../app/database/db");

/** What a serverless restart does: every person's local rows are gone. */
function wipeLocal() {
  const db = getDB();
  db.pragma("foreign_keys = OFF");
  for (const table of USER_TABLES) db.prepare(`DELETE FROM ${table}`).run();
  db.pragma("foreign_keys = ON");
}

test("accounts outlive the server's disk when a store is connected", async (t) => {
  const redis = await startFakeRedis();
  process.env.KV_REST_API_URL = redis.url;
  process.env.KV_REST_API_TOKEN = "test-token";
  const base = await startApp();
  const asha = await signUp(base);
  const CMU = courseId("211440", "1101");

  await asha.put("/api/profile", { gre_total: 320 });
  await asha.post("/api/shortlist/save", { state: { Applying: [{ id: 1, title: "CMU" }] } });
  const loan = (await asha.post("/api/loans", { lender_name: "Example Bank", principal_inr: 100000, interest_rate: 10 })).data.id;
  await asha.post(`/api/loans/${loan}/payment`, { amount: 5000 });
  const post = (await asha.post("/api/community", { category: "General", title: "Hello", content: "First post" })).data.id;
  await asha.post(`/api/courses/${CMU}/crowdsource`, { result: "admit" });

  await t.test("the same cookie finds everything after a restart", async () => {
    wipeLocal();
    assert.equal((await asha.get("/api/profile")).data.profile.gre_total, 320);
    assert.equal((await asha.get("/api/shortlist")).data.kanban_state.Applying[0].title, "CMU");
    assert.ok((await asha.get("/api/loans")).data.loans[0].total_paid_so_far === 5000);
  });

  await t.test("so does signing in on a new device", async () => {
    wipeLocal();
    const phone = browser(base);
    assert.equal((await phone.post("/auth/login", { email: "asha@example.com", password: PASSWORD })).status, 200);
    assert.equal((await phone.get("/api/profile")).data.profile.gre_total, 320);
  });

  await t.test("shared posts and outcomes come back too", async () => {
    wipeLocal();
    const guest = browser(base);
    assert.equal((await guest.get(`/api/community/${post}`)).data.post.title, "Hello");
    assert.equal((await guest.get(`/api/courses/${CMU}/crowdsourced`)).data.dataPoints.length, 1);
  });

  await t.test("an email registered on another instance cannot be taken again", async () => {
    wipeLocal();
    assert.equal((await browser(base).post("/auth/register", { email: "asha@example.com", password: PASSWORD })).status, 409);
  });

  await t.test("a change that could not be saved is reported, not hidden", async () => {
    await asha.get("/api/profile");
    redis.failing = true;
    const failed = await asha.put("/api/profile", { gre_total: 330 });
    redis.failing = false;
    assert.ok(failed.status >= 500);
    assert.equal((await asha.get("/api/profile")).data.profile.gre_total, 320);
  });

  await t.test("a deleted account leaves nothing in the store", async () => {
    assert.equal((await asha.post("/auth/delete-account", { confirm: "asha@example.com" })).status, 200);
    assert.ok(![...redis.data.keys()].some((k) => k.includes("user:") || k.includes("email:")));
    assert.equal((await browser(base).get(`/api/community/${post}`)).status, 404);
    assert.equal((await asha.get("/api/profile")).status, 401);
  });
});
