/** Safe HTML and number formatting. No page access, so tests can load it in Node. */
class Html {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const piece = (value) => {
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(piece).join("");
  if (value === null || value === undefined || value === false) return "";
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c]);
};

/** Builds HTML from a template. Everything put into it is escaped, except other html`` results. */
export const html = (strings, ...values) => new Html(strings.reduce((out, s, i) => out + s + (i < values.length ? piece(values[i]) : ""), ""));
/** Marks our own drawing code as safe. Never pass anything a person typed. */
export const drawing = (text) => new Html(text);

/** Only ordinary web addresses may become links. */
export const webLink = (url) => (/^https?:\/\//i.test(String(url || "")) ? String(url) : "");

const known = (n) => n !== null && n !== undefined && n !== "" && Number.isFinite(Number(n));
export const number = (n, digits = 0) => (known(n) ? Number(n).toLocaleString("en-IN", { maximumFractionDigits: digits }) : "Not published");
export const rupees = (n) => (known(n) ? `₹${Math.round(Number(n)).toLocaleString("en-IN")}` : "Not published");
/** Rupees the way people say them: lakh and crore. */
export function lakh(n) {
  if (!known(n)) return "Not published";
  const value = Number(n);
  const short = (v) => v.toFixed(v < 10 ? 2 : 1).replace(/\.?0+$/, "");
  if (Math.abs(value) >= 1e7) return `₹${short(value / 1e7)} crore`;
  if (Math.abs(value) >= 1e5) return `₹${short(value / 1e5)} lakh`;
  return rupees(value);
}
export function money(n, currency) {
  if (!known(n)) return "Not published";
  if (currency === "INR") return rupees(n);
  return Number(n).toLocaleString("en-US", { style: "currency", currency, maximumFractionDigits: 0 });
}
export const percent = (share) => (known(share) ? `${Math.round(Number(share) * 100)}%` : "Not published");

/** The server stores UTC times without a zone. */
export function readDate(text) {
  if (!text) return null;
  const iso = /[zZ]|[+-]\d\d:\d\d$/.test(text) || text.length <= 10 ? text : `${text.replace(" ", "T")}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}
export const day = (text) => readDate(text)?.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) || "";
export function ago(text, now = Date.now()) {
  const date = readDate(text);
  if (!date) return "";
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60000));
  if (minutes < 1) return "just now";
  for (const [size, name] of [[1440, "day"], [60, "hour"], [1, "minute"]]) {
    const n = Math.floor(minutes / size);
    if (n >= 1) return n > 30 && name === "day" ? day(text) : `${n} ${name}${n === 1 ? "" : "s"} ago`;
  }
  return "";
}
