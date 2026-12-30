/** Signed, expiring, single-purpose tokens for emailed links. */
const crypto = require("crypto");
const { sessionSecret } = require("./config");

const sign = (payload) => crypto.createHmac("sha256", sessionSecret()).update(payload).digest("base64url");

function makeToken(purpose, email, minutes, bind = "") {
  const payload = Buffer.from(
    JSON.stringify({ purpose, email, bind, exp: Date.now() + minutes * 60000 }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The payload, or null when the token is forged, expired or for another purpose. */
function readToken(purpose, token) {
  const [payload, signature, extra] = String(token || "").split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.purpose === purpose && data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

module.exports = { makeToken, readToken };
