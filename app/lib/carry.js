/**
 * Keeps accounts working on Vercel when no durable store is connected.
 *
 * There, any request can reach a server that has never seen this person. So
 * the browser holds an encrypted copy of its own account and sends it along
 * with each request. The server loads it, answers, and returns a new copy
 * after a change. Only the server can read or make one, and holding a copy
 * signs nobody in: that still takes the session cookie or the password.
 */
const crypto = require("crypto");
const express = require("express");
const fs = require("fs");
const zlib = require("zlib");
const { onVercel, getDB } = require("../database/db");
const { sessionSecret } = require("./config");
const { UserError } = require("./errors");
const { resumeUpload } = require("./files");
const store = require("./store");

const active = () => onVercel() && !store.enabled();
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

let key;
const sealingKey = () => (key ||= Buffer.from(crypto.hkdfSync("sha256", sessionSecret(), "", "cairnway-carry", 32)));

function seal(tables) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", sealingKey(), iv);
  const text = Buffer.concat([cipher.update(zlib.gzipSync(JSON.stringify(tables))), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), text]).toString("base64");
}

/** The rows inside a copy, or null when it was altered or sealed with another secret. */
function unseal(text) {
  try {
    const bytes = Buffer.from(String(text), "base64");
    const cipher = crypto.createDecipheriv("aes-256-gcm", sealingKey(), bytes.subarray(0, 12), { authTagLength: 16 });
    cipher.setAuthTag(bytes.subarray(12, 28));
    const packed = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
    return JSON.parse(zlib.gunzipSync(packed, { maxOutputLength: 20 * 1024 * 1024 }));
  } catch {
    return null;
  }
}

/** Loads the copy, then wraps the reply so it can bring a new one back. */
function unpack(req, res, copy) {
  const tables = copy ? unseal(copy) : null;
  if (tables) store.restore(getDB(), tables);

  const json = res.json.bind(res);
  res.json = (reply) => {
    res.json = json;
    const userId = res.locals.saveUser || req.session?.userId;
    const changed = req.method !== "GET" || res.locals.saveUser;
    const out = { reply };
    if (res.locals.forgetUser || (copy && !tables)) out.carry = "";
    else if (changed && userId && res.statusCode < 400) {
      const rows = store.snapshot(getDB(), userId);
      if (rows.users.length) out.carry = seal(rows);
    }
    return json(out);
  };
}

/** POST /api/carry holds another request: { method, path, body, carry }. */
function openEnvelope(req, res, next) {
  const { method, path, body, carry } = req.body || {};
  if (!METHODS.has(method) || !/^\/(api|auth)\//.test(path) || /^\/api\/carry\b/.test(path)) throw new UserError("That request is not valid");
  req.method = method;
  req.url = path;
  req.originalUrl = path;
  req.query = req.app.get("query parser fn")(path.split("?")[1] || "");
  req.body = body || {};
  unpack(req, res, carry);
  next();
}

/** An upload brings its copy as a form field, because a file does not fit in JSON. */
function openUpload(req, res, next) {
  if (!req.session?.userId) return next();
  return resumeUpload(req, res, (err) => {
    if (err) return next(err);
    if (req.file) res.on("finish", () => res.statusCode === 401 && fs.rmSync(req.file.path, { force: true }));
    unpack(req, res, req.body.carry);
    return next();
  });
}

const only = (handler) => (req, res, next) => (active() ? handler(req, res, next) : next());

function mountCarry(app) {
  app.post("/api/carry", only(express.json({ limit: "4mb" })), only(openEnvelope));
  app.post("/api/resumes/upload", only(openUpload));
}

module.exports = { active, mountCarry, seal, unseal };
