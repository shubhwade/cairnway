const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
require("../helper");
const { getDB } = require("../../app/database/db");
const { notesFor } = require("../../scripts/release-notes");

const ROOT = path.join(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const DOCS = ["README.md", "CONTRIBUTING.md", "SECURITY.md", "CHANGELOG.md", "THIRD_PARTY.md", "docs/METHODOLOGY.md", "docs/DATA.md", "docs/DEPLOY.md"];

test("every file and picture the documents point to exists", () => {
  for (const doc of DOCS) {
    const text = read(doc);
    for (const [, target] of [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/src="([^"]+)"/g)]) {
      if (/^(https?:|#)/.test(target)) continue;
      assert.ok(fs.existsSync(path.join(ROOT, path.dirname(doc), target.split("#")[0])), `${doc} points to ${target}`);
    }
  }
});

test("counts in the README and on the pages match the catalogue", () => {
  const db = getDB();
  const count = (sql) => db.prepare(`SELECT COUNT(*) FROM ${sql}`).pluck().get().toLocaleString("en-US");
  const readme = read("README.md");
  for (const n of [count("courses"), count("universities WHERE data_source = 'college_scorecard'"), count("universities WHERE data_source <> 'college_scorecard'")]) assert.ok(readme.includes(n), n);
  for (const view of ["landing", "universities"]) assert.ok(read(`app/views/${view}.html`).includes(count("universities")), view);
  for (const view of ["landing", "courses", "sources"]) assert.ok(read(`app/views/${view}.html`).includes(count("courses")), view);
});

test("the changelog covers the version in package.json", () => {
  const { version } = require("../../package.json");
  assert.ok(notesFor(read("CHANGELOG.md"), version).length > 100);
  assert.equal(require("../../package-lock.json").version, version);
});

test("the example in the README runs", () => {
  const run = spawnSync(process.execPath, ["examples/estimate.js"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /₹68,142 a month/);
});

test("every setting the server reads is in .env.example", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "public" ? [] : walk(path.join(dir, e.name))) : path.join(dir, e.name)));
  const example = read(".env.example");
  // Set by the host or by tests, never by hand.
  const automatic = new Set(["NODE_ENV", "VERCEL", "VERCEL_ENV", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL", "CAIRNWAY_OFFLINE", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]);
  for (const file of walk(path.join(ROOT, "app")).filter((f) => f.endsWith(".js"))) {
    for (const [, name] of fs.readFileSync(file, "utf8").matchAll(/process\.env\.([A-Z_]+)/g)) {
      assert.ok(automatic.has(name) || example.includes(name), `${name} in ${path.basename(file)}`);
    }
  }
});
