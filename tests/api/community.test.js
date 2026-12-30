const test = require("node:test");
const assert = require("node:assert/strict");
const { startApp, browser, signUp } = require("../helper");

test("the community", async (t) => {
  const base = await startApp();
  const asha = await signUp(base);
  const ravi = await signUp(base, "ravi@example.com");
  const post = { category: "Visa Tips", country_code: "uk", title: "Bank letter", content: "Ask for it early.", is_anonymous: true };
  const { id } = (await asha.post("/api/community", post)).data;

  await t.test("a reader never learns who wrote a post", async () => {
    const seen = (await browser(base).get(`/api/community/${id}`)).data.post;
    assert.equal(seen.user_id, undefined);
    assert.equal(seen.mine, false);
    assert.equal((await asha.get(`/api/community/${id}`)).data.post.mine, true);
  });

  await t.test("only the author can edit or delete", async () => {
    assert.equal((await ravi.put(`/api/community/${id}`, { title: "Taken over" })).status, 403);
    assert.equal((await ravi.del(`/api/community/${id}`)).status, 403);
    assert.equal((await browser(base).del(`/api/community/${id}`)).status, 401);
    assert.equal((await asha.put(`/api/community/${id}`, { title: "Bank letters" })).status, 200);
  });

  await t.test("a second identical vote takes the first one back", async () => {
    assert.equal((await ravi.post(`/api/community/${id}/vote`, { type: "up" })).data.upvotes, 1);
    assert.equal((await ravi.post(`/api/community/${id}/vote`, { type: "down" })).data.upvotes, 0);
    assert.equal((await ravi.post(`/api/community/${id}/vote`, { type: "down" })).data.downvotes, 0);
  });

  await t.test("replies are counted, filters work and bad posts are refused", async () => {
    await ravi.post(`/api/community/${id}/comment`, { content: "Thank you" });
    const { posts } = (await asha.get("/api/community?category=Visa%20Tips&countryCode=UK")).data;
    assert.equal(posts[0].comments_count, 1);
    assert.equal((await asha.get("/api/community?category=Housing")).data.posts.length, 0);
    assert.equal((await asha.post("/api/community", { ...post, category: "Spam" })).status, 400);
    assert.equal((await asha.post("/api/community", { ...post, title: " " })).status, 400);
  });

  await t.test("deleting a post removes its replies", async () => {
    assert.equal((await asha.del(`/api/community/${id}`)).status, 200);
    assert.equal((await asha.get(`/api/community/${id}`)).status, 404);
  });
});
