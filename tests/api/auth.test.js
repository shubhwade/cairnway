const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser, signUp, PASSWORD } = require("../helper");
const { makeToken } = require("../../app/lib/tokens");
const { getDB } = require("../../app/database/db");

test("accounts", async (t) => {
  const base = await startApp();
  const asha = await signUp(base);

  await t.test("a new account is signed in and private pages answer it", async () => {
    const { data } = await asha.get("/auth/me");
    assert.equal(data.user.email, "asha@example.com");
    assert.equal(data.user.password_hash, undefined);
    assert.equal(data.user.session_key, undefined);
    assert.equal((await browser(base).get("/api/profile")).status, 401);
  });

  await t.test("a taken email, a short password and a bad email are refused", async () => {
    const guest = browser(base);
    assert.equal((await guest.post("/auth/register", { email: "ASHA@example.com", password: PASSWORD })).status, 409);
    assert.equal((await guest.post("/auth/register", { email: "b@example.com", password: "short" })).status, 400);
    assert.equal((await guest.post("/auth/register", { email: "nonsense", password: PASSWORD })).status, 400);
  });

  await t.test("a wrong password and an unknown email look the same", async () => {
    const wrong = await browser(base).post("/auth/login", { email: "asha@example.com", password: "wrong password" });
    const unknown = await browser(base).post("/auth/login", { email: "nobody@example.com", password: "wrong password" });
    assert.deepEqual([wrong.status, wrong.data], [unknown.status, unknown.data]);
  });

  await t.test("the session cookie cannot be edited", async () => {
    const thief = browser(base);
    const forged = Buffer.from(JSON.stringify({ userId: 1, key: "x" })).toString("base64");
    thief.jar.set("cairnway", forged);
    thief.jar.set("cairnway.sig", asha.jar.get("cairnway.sig"));
    assert.equal((await thief.get("/api/profile")).status, 401);
  });

  await t.test("a reset link changes the password once and signs other devices out", async () => {
    const crypto = require("node:crypto");
    const hash = getDB().prepare("SELECT password_hash FROM users WHERE email = 'asha@example.com'").pluck().get();
    const mark = crypto.createHash("sha256").update(hash).digest("base64url").slice(0, 16);
    const token = makeToken("reset", "asha@example.com", 5, mark);
    const guest = browser(base);
    assert.equal((await guest.post("/auth/password-reset", { token, newPassword: "a brand new password" })).status, 200);
    assert.equal((await guest.post("/auth/password-reset", { token, newPassword: "a second new password" })).status, 400);
    assert.equal((await asha.get("/api/profile")).status, 401);
    assert.equal((await asha.post("/auth/login", { email: "asha@example.com", password: "a brand new password" })).status, 200);
  });

  await t.test("a confirmation link cannot be used to reset a password", async () => {
    const token = makeToken("verify", "asha@example.com", 5);
    assert.equal((await browser(base).post("/auth/password-reset", { token, newPassword: PASSWORD })).status, 400);
  });

  await t.test("email features say so when email is not set up", async () => {
    assert.equal((await browser(base).post("/auth/magic-link", { email: "asha@example.com" })).status, 503);
  });

  await t.test("changes sent from another website are refused", async () => {
    const { status } = await asha.post("/auth/logout", {}, { Origin: "https://evil.example" });
    assert.equal(status, 403);
  });

  await t.test("deleting an account needs its email and removes everything", async () => {
    assert.equal((await asha.post("/auth/delete-account", { confirm: "no" })).status, 400);
    assert.equal((await asha.post("/auth/delete-account", { confirm: "asha@example.com" })).status, 200);
    for (const table of ["users", "student_profiles"]) {
      assert.equal(getDB().prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get(), 0, table);
    }
  });
});

test("the strict limiter stops password guessing", async () => {
  const base = await startApp();
  const statuses = [];
  for (let i = 0; i < 25; i += 1) statuses.push((await browser(base).post("/auth/login", { email: "x@example.com", password: "guess" })).status);
  assert.equal(statuses.at(-1), 429);
});
