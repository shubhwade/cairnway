/** A river stone: flat base, domed top. */
export const stone = (x, y, w, h, fill) =>
  `<path fill="${fill}" d="M${x - w / 2} ${y - h * 0.3}C${x - w / 2} ${y - h * 0.85} ${x - w * 0.3} ${y - h} ${x + w * 0.04} ${y - h}S${x + w / 2} ${y - h * 0.8} ${x + w / 2} ${y - h * 0.32} ${x + w * 0.38} ${y} ${x} ${y} ${x - w / 2} ${y} ${x - w / 2} ${y - h * 0.3}z"/>`;
