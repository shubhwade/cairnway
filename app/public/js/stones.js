/** A river stone: flat base, domed top, a light edge from the upper left. */
export const stone = (x, y, w, h, fill, light) =>
  `<path fill="${fill}" d="M${x - w / 2} ${y - h * 0.3}C${x - w / 2} ${y - h * 0.85} ${x - w * 0.3} ${y - h} ${x + w * 0.04} ${y - h}S${x + w / 2} ${y - h * 0.8} ${x + w / 2} ${y - h * 0.32} ${x + w * 0.38} ${y} ${x} ${y} ${x - w / 2} ${y} ${x - w / 2} ${y - h * 0.3}z"/>` +
  `<path fill="none" stroke="${light}" stroke-width="${Math.max(2, h * 0.07)}" stroke-linecap="round" d="M${x - w * 0.4} ${y - h * 0.62}C${x - w * 0.34} ${y - h * 0.82} ${x - w * 0.2} ${y - h * 0.87} ${x - w * 0.04} ${y - h * 0.88}"/>`;
