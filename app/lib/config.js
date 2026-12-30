const crypto = require("crypto");

const isProduction = () => process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

/** A setting without the quotes, spaces or NAME= that often come along when it is pasted. */
const tidy = (value) =>
  String(value || "").trim().replace(/^(export\s+)?[A-Z][A-Z0-9_]*\s*=\s*/, "").replace(/^(["'`])(.*)\1$/, "$2").trim();

let devSecret = null;

/** The cookie and link signing key. Production refuses to start without one. */
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (isProduction()) throw new Error("SESSION_SECRET is not set. Add a long random value and redeploy.");
  devSecret = devSecret || crypto.randomBytes(32).toString("hex");
  return devSecret;
}

/**
 * The site's public address, used in emailed links and the Google callback.
 * It never comes from the request's Host header, which a visitor controls.
 */
function baseUrl() {
  const address = tidy(process.env.BASE_URL).replace(/\/+$/, "");
  if (address) return /^https?:\/\//.test(address) ? address : `https://${address}`;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://localhost:${process.env.PORT || 3000}`;
}

module.exports = { tidy, isProduction, sessionSecret, baseUrl };
