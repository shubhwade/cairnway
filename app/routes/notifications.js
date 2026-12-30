const express = require("express");
const { getDB } = require("../database/db");

const router = express.Router();

router.get("/", (req, res) => {
  const notifications = getDB().prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 200").all(req.user.id);
  return res.json({ ok: true, notifications, unread: notifications.filter((n) => !n.is_read).length });
});

router.post("/mark-all-read", (req, res) => {
  getDB().prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.user.id);
  return res.json({ ok: true });
});

module.exports = router;
