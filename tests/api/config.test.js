const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { startApp, browser } = require("../helper");

const ROOT = path.join(__dirname, "..", "..");

test("a production start without a session secret fails safely", async () => {
  const script = `
    const app = require("./api/index.js");
    const res = { setHeader() {}, end(body) { console.log(this.statusCode + "|" + body); } };
    app({}, res);`;
  const run = spawnSync(process.execPath, ["-e", script], {
    cwd: ROOT, encoding: "utf8", env: { ...process.env, VERCEL: "1", SESSION_SECRET: "" },
  });
  assert.match(run.stdout, /^503\|Cairnway is not set up/);
  assert.doesNotMatch(run.stdout, /SESSION_SECRET|node_modules/);
  assert.match(run.stderr, /SESSION_SECRET is not set/);
});

test("the running site", async (t) => {
  const base = await startApp();
  const web = browser(base);

  await t.test("status reports the data and the optional features", async () => {
    const { data } = await web.get("/api/status");
    assert.equal(data.version, require("../../package.json").version);
    assert.equal(data.durable, true);
    assert.deepEqual(data.features, { ai: false, email: false, google: false });
  });

  await t.test("security headers are strict and scripts must come from this site", async () => {
    const { headers } = await web.get("/");
    assert.match(headers.get("content-security-policy"), /script-src 'self';/);
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.equal(headers.get("x-powered-by"), null);
  });

  await t.test("an unknown page gets a friendly 404", async () => {
    const { status, data } = await web.get("/nowhere", { Accept: "text/html" });
    assert.equal(status, 404);
    assert.match(data, /This path ends here/);
  });

  await t.test("links in emails never use the request's host name", () => {
    const { baseUrl } = require("../../app/lib/config");
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "cairnway.example";
    assert.equal(baseUrl(), "https://cairnway.example");
    process.env.BASE_URL = "https://plan.example/";
    assert.equal(baseUrl(), "https://plan.example");
  });

  await t.test("AI falls through to the next provider and then gives up cleanly", async () => {
    const { complete, parseJson } = require("../../app/lib/ai");
    await assert.rejects(complete({ system: "s", user: "u" }), /No AI provider/);
    assert.deepEqual(parseJson('Sure: {"a": 1}'), { a: 1 });
    assert.equal(parseJson("nothing here"), null);
  });

});
