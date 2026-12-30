const test = require("node:test");
const assert = require("node:assert/strict");

test("the globe's geometry", async (t) => {
  const { along, nearSide, vector } = await import("../../app/public/js/sphere.js");
  const { LAND } = await import("../../app/public/js/land.js");
  const close = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));

  await t.test("a route starts and ends where it should and stays on the surface", () => {
    const delhi = vector([77.2, 28.6]), tokyo = vector([139.7, 35.7]);
    close(along(delhi, tokyo, 0), delhi);
    close(along(delhi, tokyo, 1), tokyo);
    assert.ok(Math.abs(Math.hypot(...along(delhi, tokyo, 0.4)) - 1) < 1e-9);
  });

  await t.test("a shape is whole in front, gone behind, and closed along the rim between", () => {
    const front = [[0.1, 0, 0.9], [0, 0.1, 0.9], [-0.1, 0, 0.9]];
    assert.deepEqual(nearSide(front), front);
    assert.deepEqual(nearSide(front.map(([x, y]) => [x, y, -0.9])), []);
    const cut = nearSide([[0.8, 0.3, 0.5], [0.8, 0.3, -0.5], [0.8, -0.3, -0.5], [0.8, -0.3, 0.5]]);
    assert.ok(cut.length > 4);
    assert.ok(cut.every(([x]) => x > 0), "the rim is followed the short way round");
  });

  await t.test("every coastline is made of real places", () => {
    for (const flat of LAND) {
      assert.equal(flat.length % 2, 0);
      for (let i = 0; i < flat.length; i += 2) assert.ok(Math.abs(flat[i]) <= 180.1 && Math.abs(flat[i + 1]) <= 90.1);
    }
  });
});
