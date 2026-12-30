const express = require("express");
const { getDB } = require("../database/db");
const { requireAuth } = require("../lib/middleware");
const { paging, validateInput, rateLimitMiddleware } = require("../lib/security");
const { asyncHandler } = require("../lib/errors");
const store = require("../lib/store");

const router = express.Router();
const CATEGORIES = ["Admit Stories", "Expense Reports", "Loan Reviews", "Visa Tips", "Housing", "General"];
const postLimit = rateLimitMiddleware(30, 15 * 60 * 1000);

const PUBLIC = `id, category, country_code, university_slug, title, content, upvotes, downvotes, comments_count,
                is_verified, is_pinned, is_anonymous, created_at`;
const findPost = (id) => getDB().prepare("SELECT * FROM community_posts WHERE id = ?").get(Number(id));

// Bring in posts written on other instances first.
router.use(asyncHandler(async (req, res, next) => {
  await store.pullPosts();
  next();
}));

function readPost(body) {
  const title = validateInput(body?.title, "string", { required: true, max: 160 });
  const content = validateInput(body?.content, "string", { required: true, max: 8000 });
  if (!title.valid) return { error: `Title: ${title.error}` };
  if (!content.valid) return { error: `Post: ${content.error}` };
  return { title: title.value, content: content.value };
}

router.get("/", (req, res) => {
  const { page, limit, offset } = paging(req.query);
  const where = [];
  const values = [];
  for (const [param, column] of [["category", "category"], ["countryCode", "country_code"], ["universitySlug", "university_slug"]]) {
    if (!req.query[param]) continue;
    where.push(`${column} = ?`);
    values.push(param === "countryCode" ? String(req.query[param]).toLowerCase() : String(req.query[param]));
  }
  const order = req.query.sortBy === "top" ? "upvotes DESC, created_at DESC" : "created_at DESC, id DESC";
  const posts = getDB()
    .prepare(`SELECT ${PUBLIC} FROM community_posts ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...values, limit, offset);
  return res.json({ ok: true, posts, page });
});

router.post("/", requireAuth, postLimit, asyncHandler(async (req, res) => {
  const post = readPost(req.body);
  if (post.error) return res.status(400).json(post);
  if (!CATEGORIES.includes(req.body.category)) return res.status(400).json({ error: "Choose a category" });
  const { lastInsertRowid } = getDB()
    .prepare(
      "INSERT INTO community_posts (user_id, category, country_code, university_slug, title, content, is_anonymous) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      req.user.id, req.body.category, String(req.body.country_code || "").toLowerCase().slice(0, 20),
      String(req.body.university_slug || "").slice(0, 200), post.title, post.content, req.body.is_anonymous ? 1 : 0,
    );
  await store.pushPost(Number(lastInsertRowid));
  return res.json({ ok: true, id: Number(lastInsertRowid) });
}));

router.get("/:id", (req, res) => {
  const db = getDB();
  const post = db.prepare(`SELECT ${PUBLIC}, user_id FROM community_posts WHERE id = ?`).get(Number(req.params.id));
  if (!post) return res.status(404).json({ error: "That post is gone" });
  // Say whether it is the reader's own post; never say whose it is.
  const { user_id: author, ...shown } = post;
  const comments = db.prepare("SELECT id, content, created_at FROM community_comments WHERE post_id = ? ORDER BY created_at, id").all(post.id);
  return res.json({ ok: true, post: { ...shown, mine: Boolean(req.user && author === req.user.id) }, comments });
});

/** Loads the post and refuses unless the signed-in person wrote it. */
function ownPost(req, res, next) {
  const post = findPost(req.params.id);
  if (!post) return res.status(404).json({ error: "That post is gone" });
  if (post.user_id !== req.user.id) return res.status(403).json({ error: "You can only change your own posts" });
  req.post = post;
  return next();
}

router.put("/:id", requireAuth, ownPost, asyncHandler(async (req, res) => {
  const post = readPost({ title: req.body?.title ?? req.post.title, content: req.body?.content ?? req.post.content });
  if (post.error) return res.status(400).json(post);
  getDB().prepare("UPDATE community_posts SET title = ?, content = ?, updated_at = datetime('now') WHERE id = ?").run(post.title, post.content, req.post.id);
  await store.pushPost(req.post.id);
  return res.json({ ok: true });
}));

router.delete("/:id", requireAuth, ownPost, asyncHandler(async (req, res) => {
  const db = getDB();
  db.transaction(() => {
    db.prepare("DELETE FROM community_comments WHERE post_id = ?").run(req.post.id);
    db.prepare("DELETE FROM community_votes WHERE post_id = ?").run(req.post.id);
    db.prepare("DELETE FROM community_posts WHERE id = ?").run(req.post.id);
  })();
  await store.pushPost(req.post.id);
  return res.json({ ok: true });
}));

router.post("/:id/vote", requireAuth, asyncHandler(async (req, res) => {
  const db = getDB();
  const post = findPost(req.params.id);
  if (!post) return res.status(404).json({ error: "That post is gone" });
  const type = req.body?.type === "down" ? "down" : "up";
  db.transaction(() => {
    const before = db.prepare("SELECT type FROM community_votes WHERE post_id = ? AND user_id = ?").pluck().get(post.id, req.user.id);
    db.prepare("DELETE FROM community_votes WHERE post_id = ? AND user_id = ?").run(post.id, req.user.id);
    // Voting the same way twice takes the vote back.
    if (before !== type) db.prepare("INSERT INTO community_votes (post_id, user_id, type) VALUES (?, ?, ?)").run(post.id, req.user.id, type);
    db.prepare(
      `UPDATE community_posts SET
         upvotes = (SELECT COUNT(*) FROM community_votes WHERE post_id = @id AND type = 'up'),
         downvotes = (SELECT COUNT(*) FROM community_votes WHERE post_id = @id AND type = 'down') WHERE id = @id`,
    ).run({ id: post.id });
  })();
  await store.pushPost(post.id);
  const { upvotes, downvotes } = findPost(post.id);
  return res.json({ ok: true, upvotes, downvotes });
}));

router.post("/:id/comment", requireAuth, postLimit, asyncHandler(async (req, res) => {
  const db = getDB();
  const post = findPost(req.params.id);
  if (!post) return res.status(404).json({ error: "That post is gone" });
  const content = validateInput(req.body?.content, "string", { required: true, max: 2000 });
  if (!content.valid) return res.status(400).json({ error: `Reply: ${content.error}` });
  db.transaction(() => {
    db.prepare("INSERT INTO community_comments (post_id, user_id, content, is_anonymous) VALUES (?, ?, ?, ?)").run(post.id, req.user.id, content.value, req.body.is_anonymous ? 1 : 0);
    db.prepare("UPDATE community_posts SET comments_count = (SELECT COUNT(*) FROM community_comments WHERE post_id = @id) WHERE id = @id").run({ id: post.id });
  })();
  await store.pushPost(post.id);
  return res.json({ ok: true });
}));

module.exports = router;
