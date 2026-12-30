const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { startApp, browser, signUp } = require("../helper");
const { makePdf, SAMPLE_RESUME } = require("../make-pdf");

const form = (bytes, name = "asha.pdf", type = "application/pdf") => {
  const data = new FormData();
  data.append("file", new Blob([bytes], { type }), name);
  return data;
};

test("resumes", async (t) => {
  const base = await startApp();
  const asha = await signUp(base);
  const ravi = await signUp(base, "ravi@example.com");
  const uploaded = (await asha.post("/api/resumes/upload", form(makePdf(SAMPLE_RESUME)))).data;

  await t.test("a PDF is read, reviewed and announced", async () => {
    assert.equal(uploaded.status, "done");
    const { ai, resume } = (await asha.get(`/api/resumes/${uploaded.resumeId}`)).data;
    assert.ok(ai.skillsFound.includes("Python"));
    assert.ok(ai.strengths.length >= 2);
    assert.equal(resume.is_primary, 1);
    assert.equal(resume.storage_id, undefined);
    assert.equal((await asha.get("/api/notifications")).data.unread, 1);
  });

  await t.test("only its owner can open, change or delete it", async () => {
    const path = `/api/resumes/${uploaded.resumeId}`;
    assert.equal((await asha.get(`${path}/file`)).headers.get("content-type"), "application/pdf");
    for (const attempt of [ravi.get(path), ravi.get(`${path}/file`), ravi.del(path), ravi.put(`${path}/primary`), ravi.post(`${path}/reanalyze`)]) {
      assert.equal((await attempt).status, 404);
    }
    assert.equal((await browser(base).get(`${path}/file`)).status, 401);
    const [stored] = fs.readdirSync(process.env.UPLOAD_DIR);
    assert.equal((await browser(base).get(`/uploads/${stored}`)).status, 404);
  });

  await t.test("a file that is not a readable PDF gets a clear reason", async () => {
    assert.equal((await asha.post("/api/resumes/upload", form("hello", "a.txt", "text/plain"))).status, 400);
    const fake = (await asha.post("/api/resumes/upload", form("this is not a pdf at all"))).data;
    assert.equal(fake.status, "failed");
    assert.match(fake.message, /not a PDF/);
    const big = await asha.post("/api/resumes/upload", form(Buffer.alloc(5 * 1024 * 1024 + 10)));
    assert.equal(big.status, 413);
  });

  await t.test("deleting removes the stored file too", async () => {
    const { resumes } = (await asha.get("/api/resumes")).data;
    for (const r of resumes) assert.equal((await asha.del(`/api/resumes/${r.id}`)).status, 200);
    assert.deepEqual(fs.readdirSync(process.env.UPLOAD_DIR), []);
  });

  await t.test("the portfolio page explains what it needs when no reader is set up", async () => {
    assert.equal((await asha.post("/api/portfolios", { url: "not a url" })).status, 400);
    const { status, data } = await asha.post("/api/portfolios", { url: "https://example.com" });
    assert.equal(status, 503);
    assert.ok(data.checklist.length >= 4);
  });
});
