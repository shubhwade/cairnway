/** Accounts on a serverless host with no store: every request may meet a server that knows nobody. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { browser, PASSWORD } = require("../helper");
const { startServers } = require("../../e2e/many-servers");
const { makePdf, SAMPLE_RESUME } = require("../make-pdf");

/** Does what app/public/js/core.js does: keeps the sealed copy and sends it along. */
function keeper(base) {
  const web = browser(base);
  const self = {
    web,
    carry: "",
    async call(method, path, body) {
      const { status, data } = await web.post("/api/carry", { method, path, body, carry: self.carry });
      if (data.carry !== undefined) self.carry = data.carry;
      return { status, data: data.reply ?? data };
    },
  };
  return self;
}
const email = "asha@example.com";

test("accounts work across servers that share nothing", async (t) => {
  const { base, stop } = await startServers(3);
  t.after(stop);
  const asha = keeper(base);
  assert.equal((await asha.call("POST", "/auth/register", { email, password: PASSWORD, name: "Asha" })).status, 200);

  await t.test("what one server saved, the next ones know", async () => {
    await asha.call("PUT", "/api/profile", { gre_total: 320 });
    for (let i = 0; i < 4; i += 1) {
      assert.equal((await asha.call("GET", "/api/profile")).data.profile.gre_total, 320);
      assert.equal((await asha.web.get("/dashboard", { Accept: "text/html" })).status, 200);
    }
  });

  await t.test("a search keeps its question", async () => {
    assert.ok((await asha.call("GET", "/api/universities?search=boston&limit=3")).data.universities.every((u) => /boston/i.test(u.name + u.city)));
  });

  await t.test("a resume can be uploaded", async () => {
    const form = new FormData();
    form.append("file", new Blob([makePdf(SAMPLE_RESUME)], { type: "application/pdf" }), "asha.pdf");
    form.append("carry", asha.carry);
    const { status, data } = await asha.web.post("/api/resumes/upload", form);
    assert.equal(status, 200);
    asha.carry = data.carry;
    for (let i = 0; i < 3; i += 1) assert.equal((await asha.call("GET", "/api/resumes")).data.resumes.length, 1);
  });

  await t.test("signing out and in again finds the same plan", async () => {
    await asha.call("POST", "/auth/logout", {});
    assert.equal((await asha.call("GET", "/api/profile")).status, 401);
    assert.equal((await asha.call("POST", "/auth/login", { email, password: "not the password" })).status, 401);
    for (let i = 0; i < 3; i += 1) assert.equal((await asha.call("POST", "/auth/login", { email, password: PASSWORD })).status, 200);
    assert.equal((await asha.call("GET", "/api/profile")).data.profile.gre_total, 320);
  });

  await t.test("holding someone's copy does not sign you in", async () => {
    const thief = keeper(base);
    thief.carry = asha.carry;
    assert.equal((await thief.call("GET", "/api/profile")).status, 401);
  });

  await t.test("a copy that was changed is thrown away", async () => {
    const odd = keeper(base);
    odd.carry = `${asha.carry.slice(0, 60)}AAAA${asha.carry.slice(64)}`;
    await odd.call("GET", "/auth/me");
    assert.equal(odd.carry, "");
  });

  await t.test("an envelope can only hold a request to this site's own API", async () => {
    for (const [method, path] of [["GET", "/dashboard"], ["GET", "https://example.com/api/x"], ["POST", "/api/carry"], ["TRACE", "/api/profile"]]) {
      assert.equal((await asha.web.post("/api/carry", { method, path })).status, 400, path);
    }
  });

  await t.test("status calls it a demo and hides sign-in that would need a store", async () => {
    const { data } = await asha.web.get("/api/status");
    assert.equal(data.durable, false);
    assert.deepEqual([data.features.google, data.features.email], [false, false]);
  });

  await t.test("a deleted account is forgotten by the browser too", async () => {
    assert.equal((await asha.call("POST", "/auth/delete-account", { confirm: email })).status, 200);
    assert.equal(asha.carry, "");
  });
});
