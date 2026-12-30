/** A cut stone like the ones in the logo: six sides, soft corners. `flip` mirrors it so a stack does not repeat. */
const SIDES = [[-0.34, -1], [0.27, -0.97], [0.5, -0.55], [0.4, 0], [-0.41, 0], [-0.5, -0.42]];
export function stone(x, y, w, h, fill, flip = false) {
  const at = SIDES.map(([a, b]) => [x + a * w * (flip ? -1 : 1), y + b * h]);
  const soft = Math.min(14, h * 0.24);
  const towards = (p, q) => {
    const far = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return p.map((v, i) => (v + ((q[i] - v) * soft) / far).toFixed(1)).join(" ");
  };
  const line = at.map((p, i) => `${i ? "L" : "M"}${towards(p, at.at(i - 1))}Q${p.map((v) => v.toFixed(1)).join(" ")} ${towards(p, at[(i + 1) % at.length])}`).join("");
  return `<path fill="${fill}" d="${line}z"/>`;
}
