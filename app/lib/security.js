const { isProduction } = require("./config");

/** Validates one text value. Returns { valid, value, error }. */
function validateInput(value, type = "string", { required = false, min, max } = {}) {
  const text = value === undefined || value === null ? "" : String(value).trim();
  if (!text) return required ? { valid: false, value: null, error: "This is required" } : { valid: true, value: null, error: null };
  if (type === "email") {
    const address = text.toLowerCase();
    const valid = address.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(address);
    return valid ? { valid, value: address, error: null } : { valid, value: null, error: "Enter a valid email address" };
  }
  if (min && text.length < min) return { valid: false, value: null, error: `Must be at least ${min} characters` };
  if (max && text.length > max) return { valid: false, value: null, error: `Must be ${max} characters or fewer` };
  return { valid: true, value: text, error: null };
}

/** A finite number within limits, or the fallback. */
function boundedNumber(value, fallback, min, max) {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Page and limit from a query string, always whole and within range. */
function paging(query, defaultLimit = 20) {
  const page = Math.floor(boundedNumber(query.page, 1, 1, 100000));
  const limit = Math.floor(boundedNumber(query.limit, defaultLimit, 1, 50));
  return { page, limit, offset: (page - 1) * limit };
}

/** A LIKE pattern that treats % and _ as ordinary characters (use with ESCAPE '\\'). */
const likePattern = (text) => `%${String(text).replace(/[\\%_]/g, "\\$&")}%`;

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
].join("; ");

function securityHeaders(req, res, next) {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  if (isProduction()) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
}

/** Refuses changes sent from another site's page. */
function sameOrigin(req, res, next) {
  const origin = req.get("origin");
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !origin) return next();
  let host = "";
  try {
    host = new URL(origin).host;
  } catch {
    // An unreadable origin never matches.
  }
  if (host === req.get("host")) return next();
  return res.status(403).json({ error: "This request came from another site" });
}

/** In-memory limiter. Each limiter counts on its own, per server instance. */
function rateLimitMiddleware(maxRequests, windowMs) {
  const seen = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (seen.size > 5000) {
      for (const [ip, entry] of seen) if (entry.resetAt <= now) seen.delete(ip);
    }
    let entry = seen.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      seen.set(req.ip, entry);
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
      res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    }
    return next();
  };
}

module.exports = { validateInput, boundedNumber, paging, likePattern, securityHeaders, sameOrigin, rateLimitMiddleware };
