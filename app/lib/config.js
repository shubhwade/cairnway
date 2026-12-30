const crypto = require("crypto");

const isProduction = () => process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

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
  if (process.env.BASE_URL) return process.env.BASE_URL.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://localhost:${process.env.PORT || 3000}`;
}

module.exports = { isProduction, sessionSecret, baseUrl };
