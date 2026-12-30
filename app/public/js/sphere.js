/** The geometry behind the globe. Points are [x, y, z] on a sphere of radius 1, with z towards you. */
export const RAD = Math.PI / 180;

export const vector = ([lon, lat]) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)];
/** A point part of the way along the shortest route between two places. */
export function along(a, b, t) {
  const angle = Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) || 1e-6;
  const p = Math.sin((1 - t) * angle) / Math.sin(angle), q = Math.sin(t * angle) / Math.sin(angle);
  return a.map((v, i) => v * p + b[i] * q);
}

/** Cuts a shape at the horizon and closes it along the rim. */
export function nearSide(ring) {
  const out = [];
  const start = ring.findIndex((p, i) => p[2] >= 0 && ring.at(i - 1)[2] < 0);
  if (start < 0) return ring[0][2] >= 0 ? ring : out;
  let left = null; // the angle at which the outline went over the horizon
  for (let i = 0; i <= ring.length; i += 1) {
    const p = ring[(start + i) % ring.length], before = ring.at(((start + i) % ring.length) - 1);
    if (p[2] >= 0 !== before[2] >= 0) {
      const t = before[2] / (before[2] - p[2]);
      const angle = Math.atan2(before[1] + (p[1] - before[1]) * t, before[0] + (p[0] - before[0]) * t);
      if (p[2] < 0) left = angle;
      else if (left !== null) {
        const sweep = ((angle - left + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        for (let k = 1; k < 12; k += 1) out.push([Math.cos(left + (sweep * k) / 12), Math.sin(left + (sweep * k) / 12)]);
      }
      out.push([Math.cos(angle), Math.sin(angle)]);
    }
    if (p[2] >= 0 && i < ring.length) out.push(p);
  }
  return out;
}
