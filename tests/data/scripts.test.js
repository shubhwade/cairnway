const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { notesFor } = require("../../scripts/release-notes");
const { collectLinks } = require("../../scripts/check-links");

const python = (code) => spawnSync("python3", ["-c", `import sys; sys.dont_write_bytecode = True; sys.path.insert(0, "scripts"); ${code}`], { cwd: path.join(__dirname, "..", ".."), encoding: "utf8" });

test("release notes are one version's section of the changelog", () => {
  const log = "# Changelog\n\n## 1.1.0 - later\n\nNew.\n\n## 1.0.0 - first\n\nOld.\n";
  assert.equal(notesFor(log, "v1.0.0"), "Old.");
  assert.equal(notesFor(log, "1.1.0"), "New.");
  assert.throws(() => notesFor(log, "v1.0"), /no section/);
});

test("the homepage figures match the catalogue", () => {
  require("../helper");
  const { getDB } = require("../../app/database/db");
  const home = require("../../scripts/build-home");
  assert.equal(fs.readFileSync(home.FILE, "utf8"), home.text(home.build(getDB())), "run node scripts/build-home.js");
});

test("the link check covers rules, scholarships and lenders", () => {
  const links = [...collectLinks()];
  assert.ok(links.length > 70);
  assert.ok(links.every(([url, where]) => url.startsWith("https://") && where.length));
});

test("exchange rates are turned into rupees, with the dirham's fixed peg", { skip: spawnSync("python3", ["--version"]).error && "Python is not installed" }, () => {
  const run = python(`import build_rates as b; print(b.to_rupees({"rates": {"INR": 90, "GBP": 0.75}}, ["INR", "USD", "GBP", "AED"]))`);
  assert.equal(run.stdout.trim(), "{'INR': 1, 'USD': 90.0, 'GBP': 120.0, 'AED': 24.5065}", run.stderr);
});

test("the Scorecard's suppressed values stay empty", { skip: spawnSync("python3", ["--version"]).error && "Python is not installed" }, () => {
  const run = python(`import build_scorecard as b; print([b.number(v) for v in ["PS", "PrivacySuppressed", "NA", "", None, "12", "0.5"]])`);
  assert.equal(run.stdout.trim(), "[None, None, None, None, None, 12, 0.5]", run.stderr);
});
