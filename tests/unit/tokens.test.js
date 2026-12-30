const test = require("node:test");
const assert = require("node:assert/strict");
require("../helper");
const { makeToken, readToken } = require("../../app/lib/tokens");

test("a token works only for the purpose it was made for", () => {
  const token = makeToken("verify", "asha@example.com", 5);
  assert.equal(readToken("verify", token).email, "asha@example.com");
  assert.equal(readToken("reset", token), null);
  assert.equal(readToken("signin", token), null);
});

test("expired, altered and malformed tokens are refused", () => {
  assert.equal(readToken("reset", makeToken("reset", "a@example.com", -1)), null);
  const [payload, signature] = makeToken("reset", "a@example.com", 5).split(".");
  const other = Buffer.from(JSON.stringify({ purpose: "reset", email: "b@example.com", exp: Date.now() + 1e6 })).toString("base64url");
  assert.equal(readToken("reset", `${other}.${signature}`), null);
  assert.equal(readToken("reset", `${payload}.${signature}.x`), null);
  for (const bad of ["", null, undefined, "a", "a.b"]) assert.equal(readToken("reset", bad), null);
});
