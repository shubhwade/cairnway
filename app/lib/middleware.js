const crypto = require("crypto");
const { getDB } = require("../database/db");
const carry = require("./carry");

function endSession(req) {
  req.session.userId = undefined;
  req.session.key = undefined;
}

/**
 * Attaches req.user when the cookie's key matches the account. The key changes
 * on a password reset, which signs every other device out.
 */
function loadUser(req, res, next) {
  const { userId, key } = req.session || {};
  if (userId) {
    const user = getDB().prepare("SELECT * FROM users WHERE id = ?").get(userId);
    if (user && key && user.session_key === key) req.user = user;
    // This server may simply not have met them yet. Their browser can still say.
    else if (user || !carry.active()) endSession(req);
  }
  next();
}

function startSession(req, res, user) {
  req.session.userId = user.id;
  req.session.key = user.session_key;
  res.locals.saveUser = user.id;
}

const newSessionKey = () => crypto.randomBytes(18).toString("base64url");

function requireAuth(req, res, next) {
  if (req.user) return next();
  return res.status(401).json({ error: "Please sign in first" });
}

function requireAdmin(req, res, next) {
  if (req.user?.is_admin) return next();
  return res.status(403).json({ error: "This page is for administrators" });
}

module.exports = { loadUser, startSession, newSessionKey, requireAuth, requireAdmin };
