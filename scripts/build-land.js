/**
 * Makes app/public/js/land.js, the coastlines behind the globe, from Natural
 * Earth's public domain 1:110m land outline.
 *
 *   npm pack world-atlas@2 && tar xzf world-atlas-*.tgz
 *   node scripts/build-land.js package/land-110m.json
 */
const fs = require("node:fs");
const path = require("node:path");

/** Rings of [longitude, latitude], thinned to points at least `step` degrees apart. */
function rings(topology, step = 1.4) {
  const { scale, translate } = topology.transform;
  const arcs = topology.arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [((x += dx) * scale[0]) + translate[0], ((y += dy) * scale[1]) + translate[1]]);
  });
  const line = (i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]);
  const shapes = topology.objects.land.geometries.flatMap((g) => (g.type === "Polygon" ? [g.arcs] : g.arcs));
  return shapes
    .map(([outer]) => outer.flatMap(line))
    .map((ring) => ring.reduce((kept, p) => {
      const last = kept.at(-1);
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= step) kept.push(p);
      return kept;
    }, []))
    .filter((ring) => ring.length > 3)
    .map((ring) => ring.map(([lon, lat]) => [Math.round(lon * 10) / 10, Math.round(lat * 10) / 10]));
}

if (require.main === module) {
  const land = rings(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
  const file = path.join(__dirname, "..", "app", "public", "js", "land.js");
  fs.writeFileSync(file, `// Coastlines from Natural Earth (public domain). Made by scripts/build-land.js.\nexport const LAND = ${JSON.stringify(land.map((ring) => ring.flat()))};\n`);
  console.log(`${land.length} shapes, ${land.flat().length} points`);
}

module.exports = { rings };
