const { getDB } = require("../database/db");

/** Adds an item to someone's notifications page. */
function notify(userId, { type, title, body = "", url = "" }) {
  getDB()
    .prepare("INSERT INTO notifications (user_id, type, title, body, action_url) VALUES (?, ?, ?, ?, ?)")
    .run(userId, type, title, body, url);
}

module.exports = { notify };
