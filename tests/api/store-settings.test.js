const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser, PASSWORD } = require("../helper");
const { startFakeRedis } = require("../fake-redis");

test("the store explains itself when its settings are wrong", async (t) => {
  const redis = await startFakeRedis();
  const web = browser(await startApp());
  const set = (url, token = "test-token") => Object.assign(process.env, { KV_REST_API_URL: url, KV_REST_API_TOKEN: token });
  const status = async () => (await web.get("/api/status")).data;
  const register = () => web.post("/auth/register", { email: "asha@example.com", password: PASSWORD });

  await t.test("quotes, spaces and a pasted name do no harm", async () => {
    for (const url of [` "${redis.url}" `, `KV_REST_API_URL="${redis.url}/"`, `'${redis.url}'`]) {
      set(url, '"test-token"\n');
      assert.equal((await status()).problem, null, url);
    }
  });

  await t.test("a prefix chosen in Vercel is understood", async () => {
    set("", "");
    Object.assign(process.env, { STORAGE_KV_REST_API_URL: redis.url, STORAGE_KV_REST_API_TOKEN: "wrong" });
    assert.match((await status()).problem, /refused KV_REST_API_TOKEN/);
    delete process.env.STORAGE_KV_REST_API_URL;
    delete process.env.STORAGE_KV_REST_API_TOKEN;
  });

  await t.test("each mistake is named", async () => {
    for (const [url, token, words] of [
      ["redis://default:abc@example.upstash.io:6379", "test-token", /redis:\/\/ address/],
      [redis.url, "", /KV_REST_API_TOKEN is empty/],
      ["", "test-token", /KV_REST_API_URL is empty/],
      [redis.url, "https://example.upstash.io", /not a token/],
      [redis.url, "wrong", /refused KV_REST_API_TOKEN/],
      ["http://127.0.0.1:9", "test-token", /Nothing answered/],
    ]) {
      set(url, token);
      const { problem } = await status();
      assert.match(problem, words);
      assert.ok(!problem.includes("example.upstash.io"), "it must not repeat a setting");
    }
  });

  await t.test("a read-only token is caught before anyone signs up", async () => {
    set(`${redis.url}/`);
    redis.readOnly = true;
    assert.match((await status()).problem, /read-only token/);
    redis.readOnly = false;
  });

  await t.test("a person gets a plain answer, and no account is left half made", async () => {
    set(redis.url, "wrong");
    const reply = await register();
    assert.equal(reply.status, 503);
    assert.match(reply.data.error, /cannot reach its account database/);
    set(redis.url);
    assert.equal((await register()).status, 200);
  });

  await t.test("a bare endpoint is read as https", () => {
    const { tidy, baseUrl } = require("../../app/lib/config");
    assert.equal(tidy('KV_REST_API_URL="example.upstash.io"'), "example.upstash.io");
    process.env.BASE_URL = '"cairnway.example/"';
    assert.equal(baseUrl(), "https://cairnway.example");
  });
});
