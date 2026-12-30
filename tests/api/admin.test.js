const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser, signUp } = require("../helper");
const { makeToken } = require("../../app/lib/tokens");

test("administration", async (t) => {
  process.env.ADMIN_EMAIL = "owner@example.com";
  const base = await startApp();
  const owner = await signUp(base, "owner@example.com");

  await t.test("claiming the owner's email is not enough", async () => {
    assert.equal((await owner.get("/api/admin/stats")).status, 403);
    assert.equal((await browser(base).get("/api/admin/stats")).status, 403);
  });

  await t.test("confirming that inbox gives access", async () => {
    const token = makeToken("verify", "owner@example.com", 5);
    const visit = await owner.get(`/auth/verify-email?token=${encodeURIComponent(token)}`);
    assert.equal(visit.headers.get("location"), "/dashboard?verified=1");
    const { status, data } = await owner.get("/api/admin/stats");
    assert.equal(status, 200);
    assert.equal(data.counts.Courses, 13720);
  });

  await t.test("the reference data can be reloaded", async () => {
    assert.equal((await owner.post("/api/admin/sync/reference")).data.courses, 13720);
  });
});
