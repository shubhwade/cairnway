const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");

const { getDB } = require("../database/db");
const email = require("../lib/email");
const store = require("../lib/store");
const carry = require("../lib/carry");
const { makeToken, readToken } = require("../lib/tokens");
const { validateInput, rateLimitMiddleware } = require("../lib/security");
const { asyncHandler } = require("../lib/errors");
const { startSession, newSessionKey, requireAuth } = require("../lib/middleware");

const router = express.Router();
const strictLimit = rateLimitMiddleware(20, 15 * 60 * 1000);
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10);

const canEmail = () => !carry.active() && email.emailConfigured();
const publicUser = (u) => ({
  id: u.id, email: u.email, name: u.name, avatar: u.avatar,
  email_verified: u.email_verified, onboarding_done: u.onboarding_done, is_admin: u.is_admin,
});
const findByEmail = (address) => getDB().prepare("SELECT * FROM users WHERE email = ?").get(address);
// A reset link stops working once the password it was issued for has changed.
const passwordMark = (user) => crypto.createHash("sha256").update(user.password_hash || "none").digest("base64url").slice(0, 16);

/** ADMIN_EMAIL gets admin rights only once that inbox has been proven. */
function grantAdmin(user) {
  const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (admin && user.email === admin && user.email_verified) {
    getDB().prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(user.id);
  }
}

function createUser({ address, name = "", hash = null, googleId = null, avatar = "", verified = 0 }) {
  const db = getDB();
  const create = db.transaction(() => {
    const info = db
      .prepare(
        "INSERT INTO users (email, name, password_hash, google_id, avatar, email_verified, session_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(address, name, hash, googleId, avatar, verified, newSessionKey());
    db.prepare("INSERT INTO student_profiles (user_id) VALUES (?)").run(info.lastInsertRowid);
    return db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid);
  });
  return create();
}

function badInput(res, checks) {
  const failed = checks.find(([, check]) => !check.valid);
  if (!failed) return false;
  res.status(400).json({ error: `${failed[0]}: ${failed[1].error}` });
  return true;
}

const readEmail = (value) => validateInput(value, "email", { required: true });

/** Passwords are never trimmed or altered. */
function readPassword(value) {
  const text = typeof value === "string" ? value : "";
  if (text.length < 8) return { valid: false, error: "Must be at least 8 characters" };
  // bcrypt ignores everything after 72 bytes, so do not pretend otherwise.
  if (Buffer.byteLength(text) > 72) return { valid: false, error: "Must be 72 bytes or shorter" };
  return { valid: true, value: text };
}

router.post("/register", strictLimit, asyncHandler(async (req, res) => {
  const address = readEmail(req.body.email);
  const password = readPassword(req.body.password);
  const name = validateInput(req.body.name, "string", { max: 120 });
  if (badInput(res, [["Email", address], ["Password", password], ["Name", name]])) return;

  await store.pullByEmail(address.value);
  if (findByEmail(address.value)) return res.status(409).json({ error: "This email already has an account. Sign in instead." });

  const user = createUser({
    address: address.value,
    name: name.value || "",
    hash: await bcrypt.hash(password.value, 10),
  });
  if (!(await store.claimEmail(user.email, user.id))) {
    getDB().transaction(() => store.deleteOwned(getDB(), user.id))();
    return res.status(409).json({ error: "This email already has an account. Sign in instead." });
  }
  startSession(req, res, user);

  let verificationSent = false;
  if (canEmail()) {
    verificationSent = await email
      .sendVerification(user.email, makeToken("verify", user.email, 24 * 60))
      .then(() => true, (err) => (console.error("Verification email failed:", err.message), false));
  }
  return res.json({ ok: true, userId: user.id, verificationSent });
}));

router.post("/login", strictLimit, asyncHandler(async (req, res) => {
  const address = readEmail(req.body.email);
  if (badInput(res, [["Email", address]])) return;
  await store.pullByEmail(address.value);
  const user = findByEmail(address.value);
  // Compare against a dummy hash so timing does not reveal which emails exist.
  const matches = await bcrypt.compare(String(req.body.password || ""), user?.password_hash || DUMMY_HASH);
  if (!user?.password_hash || !matches) {
    const error = carry.active() && !user ? "No account with this email in this browser. This demo keeps each account in the browser that made it." : "Wrong email or password";
    return res.status(401).json({ error });
  }
  startSession(req, res, user);
  return res.json({ ok: true, user: publicUser(user) });
}));

router.post("/logout", (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

router.get("/me", (req, res) => res.json({ ok: true, user: req.user ? publicUser(req.user) : null }));

router.post("/magic-link", strictLimit, asyncHandler(async (req, res) => {
  const address = readEmail(req.body.email);
  if (badInput(res, [["Email", address]])) return;
  if (!canEmail()) {
    return res.status(503).json({ error: "Email sign-in is not set up on this site. Use your password instead." });
  }
  await store.pullByEmail(address.value);
  if (findByEmail(address.value)) {
    await email
      .sendSignInLink(address.value, makeToken("signin", address.value, 15))
      .catch((err) => console.error("Sign-in email failed:", err.message));
  }
  // Same answer either way: it must not reveal who has an account.
  return res.json({ ok: true, message: "If that email has an account, a sign-in link is on its way." });
}));

/** Shared by the two emailed links that prove control of an inbox. */
function openLink(purpose, destination) {
  return asyncHandler(async (req, res) => {
    const token = readToken(purpose, req.query.token);
    if (!token) return res.redirect("/login?error=link_expired");
    await store.pullByEmail(token.email);
    const user = findByEmail(token.email);
    if (!user) return res.redirect("/login?error=link_expired");
    getDB().prepare("UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE id = ?").run(user.id);
    grantAdmin({ ...user, email_verified: 1 });
    startSession(req, res, user);
    return res.redirect(destination);
  });
}

router.get("/magic-link/verify", openLink("signin", "/dashboard"));
router.get("/verify-email", openLink("verify", "/dashboard?verified=1"));

router.post("/onboarding-complete", requireAuth, (req, res) => {
  getDB().prepare("UPDATE users SET onboarding_done = 1, updated_at = datetime('now') WHERE id = ?").run(req.user.id);
  return res.json({ ok: true });
});

router.post("/resend-verification", strictLimit, requireAuth, asyncHandler(async (req, res) => {
  if (req.user.email_verified) return res.status(400).json({ error: "Your email is already confirmed" });
  if (!canEmail()) return res.status(503).json({ error: "Email is not set up on this site" });
  await email.sendVerification(req.user.email, makeToken("verify", req.user.email, 24 * 60));
  return res.json({ ok: true, message: "Check your inbox for the confirmation link." });
}));

router.post("/password-reset-request", strictLimit, asyncHandler(async (req, res) => {
  const address = readEmail(req.body.email);
  if (badInput(res, [["Email", address]])) return;
  if (!canEmail()) return res.status(503).json({ error: "Email is not set up on this site, so it cannot send reset links." });
  await store.pullByEmail(address.value);
  const user = findByEmail(address.value);
  if (user) {
    await email
      .sendPasswordReset(user.email, makeToken("reset", user.email, 60, passwordMark(user)))
      .catch((err) => console.error("Reset email failed:", err.message));
  }
  return res.json({ ok: true, message: "If that email has an account, a reset link is on its way." });
}));

router.post("/password-reset", strictLimit, asyncHandler(async (req, res) => {
  const password = readPassword(req.body.newPassword);
  if (badInput(res, [["Password", password]])) return;
  const token = readToken("reset", req.body.token);
  if (token) await store.pullByEmail(token.email);
  const user = token && findByEmail(token.email);
  if (!user || token.bind !== passwordMark(user)) {
    return res.status(400).json({ error: "This reset link has expired. Ask for a new one." });
  }
  getDB()
    .prepare("UPDATE users SET password_hash = ?, session_key = ?, email_verified = 1, updated_at = datetime('now') WHERE id = ?")
    .run(await bcrypt.hash(password.value, 10), newSessionKey(), user.id);
  res.locals.saveUser = user.id;
  return res.json({ ok: true, message: "Password changed. Sign in with the new one." });
}));

router.post("/delete-account", requireAuth, asyncHandler(async (req, res) => {
  if (String(req.body.confirm || "").trim().toLowerCase() !== req.user.email) {
    return res.status(400).json({ error: "Type your account email to confirm" });
  }
  const { deleteResumeFile } = require("../lib/files");
  const db = getDB();
  const { id } = req.user;
  for (const resume of db.prepare("SELECT * FROM resumes WHERE user_id = ?").all(id)) await deleteResumeFile(resume);
  await store.pullPosts();
  const posts = db.prepare("SELECT id FROM community_posts WHERE user_id = ?").pluck().all(id);
  db.transaction(() => {
    for (const post of posts) {
      db.prepare("DELETE FROM community_comments WHERE post_id = ?").run(post);
      db.prepare("DELETE FROM community_votes WHERE post_id = ?").run(post);
      db.prepare("DELETE FROM community_posts WHERE id = ?").run(post);
    }
    store.deleteOwned(db, id);
  })();
  for (const post of posts) await store.pushPost(post);
  await store.removeUser(id, req.user.email);
  res.locals.forgetUser = true;
  req.session = null;
  return res.json({ ok: true });
}));

/** Finds or creates the account for a Google profile whose email Google has verified. */
async function googleUser(profile) {
  const entry = profile.emails?.[0];
  const address = String(entry?.value || "").trim().toLowerCase();
  const verified = entry?.verified ?? profile._json?.email_verified;
  if (!address || verified === false || verified === "false") throw new Error("Google did not return a verified email");
  await store.pullByEmail(address);
  const existing = findByEmail(address);
  const avatar = profile.photos?.[0]?.value || "";
  if (existing) {
    // An unverified password account could have been planted by someone else
    // before the owner arrived, so its password must not keep working.
    getDB()
      .prepare(
        `UPDATE users SET google_id = ?, avatar = ?,
           password_hash = CASE WHEN email_verified = 1 THEN password_hash ELSE NULL END,
           session_key = CASE WHEN email_verified = 1 THEN session_key ELSE ? END,
           email_verified = 1, updated_at = datetime('now') WHERE id = ?`,
      )
      .run(profile.id, avatar, newSessionKey(), existing.id);
  }
  const user = existing
    ? findByEmail(address)
    : createUser({ address, name: profile.displayName || "", googleId: profile.id, avatar, verified: 1 });
  if (!existing && !(await store.claimEmail(address, user.id))) throw new Error("This email already has an account");
  grantAdmin(user);
  return user;
}

module.exports = router;
module.exports.googleUser = googleUser;
