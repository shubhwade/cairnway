const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { startApp, browser, signUp } = require("../helper");
const { PAGES, DOORS } = require("../../app/lib/pages");

const PUBLIC = path.join(__dirname, "..", "..", "app", "public");
const JS = path.join(PUBLIC, "js");
// admit-math.js is served from the server's own estimate code.
const read = (name) => (name === "admit-math.js" ? "export const estimateAdmission, RULES" : fs.readFileSync(path.join(JS, name), "utf8"));

test("pages", async (t) => {
  const base = await startApp();
  const asha = await signUp(base);
  const names = ["", ...Object.keys(PAGES), ...Object.keys(DOORS)];
  const html = new Map();
  for (const name of names) html.set(name, await asha.get(`/${name}`, { Accept: "text/html" }));

  await t.test("every page opens with a title, one main heading area and nothing left unfilled", () => {
    for (const [name, page] of html) {
      assert.equal(page.status, 200, name);
      assert.match(page.data, /<title>[^<{]+Cairnway[^<]*<\/title>|<title>Cairnway[^<]*<\/title>/, name);
      assert.doesNotMatch(page.data, /\{\{/, name);
      assert.match(page.data, /<h1/, name);
    }
  });

  await t.test("no page carries inline scripts, which the security policy would block", () => {
    for (const [name, page] of html) {
      assert.doesNotMatch(page.data, /<script(?![^>]*\bsrc=)/, name);
      assert.doesNotMatch(page.data, /\son[a-z]+=/i, name);
    }
  });

  await t.test("every file and page that a page points to exists", async () => {
    const targets = new Set();
    for (const { data } of html.values()) for (const [, url] of data.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) targets.add(url);
    targets.delete("/auth/google"); // answers with a redirect to Google
    for (const url of targets) assert.equal((await asha.get(url, { Accept: "text/html" })).status, 200, url);
  });

  await t.test("a visitor is sent to sign in, and back afterwards", async () => {
    const guest = browser(base);
    for (const [name, page] of Object.entries(PAGES)) {
      const reply = await guest.get(`/${name}?id=7`, { Accept: "text/html" });
      if (page.open) assert.equal(reply.status, 200, name);
      else assert.equal(reply.headers.get("location"), `/login?next=${encodeURIComponent(`/${name}?id=7`)}`, name);
    }
  });

  await t.test("the menu marks the page that is open", () => {
    assert.match(html.get("course-detail").data, /href="\/courses" data-nav aria-current="page"/);
  });
});

test("scripts only import names that exist", () => {
  const exportsOf = (file) => {
    const text = read(file);
    const found = new Set([...text.matchAll(/export (?:async )?(?:const|let|function|class) ([\w$]+)/g)].map((m) => m[1]));
    for (const [, from] of text.matchAll(/export \* from "\.\/([^"]+)"/g)) for (const name of exportsOf(from)) found.add(name);
    return found;
  };
  for (const file of fs.readdirSync(JS)) {
    for (const [, names, from] of read(file).matchAll(/import \{([^}]+)\} from "\.\/([^"]+)"/g)) {
      const available = exportsOf(from);
      for (const name of names.split(",").map((n) => n.trim().split(" as ")[0]).filter(Boolean)) assert.ok(available.has(name), `${file} imports ${name} from ${from}`);
    }
  }
});

test("page scripts never write unescaped text into a page", () => {
  for (const file of fs.readdirSync(JS)) {
    const uses = [...read(file).matchAll(/^.*(?:innerHTML|outerHTML|document\.write).*$/gm)].map((m) => m[0]);
    // core.js has the one shared draw(); the homepage draws its own fixed artwork.
    if (!["core.js", "landing.js"].includes(file)) assert.deepEqual(uses, [], file);
  }
});

test("the old name is gone", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : path.join(dir, e.name)));
  for (const file of walk(path.join(__dirname, "..", "..", "app")).filter((f) => /\.(js|html|css|sql|json)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /abroad ?ready|uni ?atlas/i, file);
  }
});
