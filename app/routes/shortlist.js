const express = require("express");
const { getDB } = require("../database/db");

const router = express.Router();
const COLUMNS = ["Researching", "Applying", "Applied", "Waiting", "Decision"];

/** Keeps only known columns and fields, with sensible limits. */
function cleanState(state) {
  const clean = {};
  const text = (value, max) => String(value ?? "").slice(0, max);
  for (const column of COLUMNS) {
    clean[column] = (Array.isArray(state[column]) ? state[column] : []).slice(0, 200).map((item) => ({
      id: text(item?.id, 60),
      title: text(item?.title, 200),
      note: text(item?.note, 500),
      slug: text(item?.slug, 200),
      website: /^https?:\/\//i.test(item?.website) ? text(item.website, 500) : "",
      is_global: Boolean(item?.is_global),
    }));
  }
  return clean;
}

router.get("/", (req, res) => {
  const row = getDB().prepare("SELECT kanban_state FROM user_shortlists WHERE user_id = ?").get(req.user.id);
  return res.json({ ok: true, kanban_state: row ? JSON.parse(row.kanban_state) : null });
});

router.post("/save", (req, res) => {
  const { state } = req.body || {};
  if (!state || typeof state !== "object" || Array.isArray(state)) return res.status(400).json({ error: "Nothing to save" });
  const clean = cleanState(state);
  getDB()
    .prepare(
      `INSERT INTO user_shortlists (user_id, kanban_state) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET kanban_state = excluded.kanban_state, updated_at = datetime('now')`,
    )
    .run(req.user.id, JSON.stringify(clean));
  return res.json({ ok: true, kanban_state: clean });
});

module.exports = router;
