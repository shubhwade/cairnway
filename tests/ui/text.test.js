const test = require("node:test");
const assert = require("node:assert/strict");

const load = () => import("../../app/public/js/text.js");

test("anything a person typed is escaped in the page", async () => {
  const { html } = await load();
  const nasty = `<img src=x onerror="alert('1')">`;
  assert.equal(String(html`<p title="${nasty}">${nasty}</p>`), "<p title=\"&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;\">&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;</p>");
  assert.equal(String(html`${[1, 2].map((n) => html`<b>${n}</b>`)}${null}${undefined}${false}${0}`), "<b>1</b><b>2</b>0");
  // An object pretending to be safe is still escaped.
  assert.equal(String(html`${{ text: "<b>", toString: () => "<b>" }}`), "&lt;b&gt;");
});

test("only web addresses become links", async () => {
  const { webLink } = await load();
  assert.equal(webLink("https://example.com"), "https://example.com");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", " https://x", "/path", null]) assert.equal(webLink(bad), "");
});

test("rupees read the way people say them", async () => {
  const { lakh, rupees, money, percent } = await load();
  assert.deepEqual([lakh(4000000), lakh(1050000), lakh(16600000), lakh(98999), lakh(null)], ["₹40 lakh", "₹10.5 lakh", "₹1.66 crore", "₹98,999", "Not published"]);
  assert.equal(rupees(6814212), "₹68,14,212");
  assert.equal(money(139825, "USD"), "$139,825");
  assert.equal(money(null, "USD"), "Not published");
  assert.equal(percent(0), "0%");
});

test("server times are read as UTC", async () => {
  const { ago, readDate } = await load();
  assert.equal(readDate("2027-01-05 10:00:00").toISOString(), "2027-01-05T10:00:00.000Z");
  const now = Date.parse("2027-01-05T12:30:00Z");
  assert.equal(ago("2027-01-05 10:00:00", now), "2 hours ago");
  assert.equal(ago("2027-01-04 10:00:00", now), "1 day ago");
  assert.equal(ago("not a date", now), "");
});
