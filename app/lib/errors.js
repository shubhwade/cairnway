/** Lets async route handlers pass their failures to Express. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** An error whose message is safe and useful to show. */
class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

const wantsJson = (req) => /^\/(api|auth)\//.test(req.originalUrl) && !req.accepts(["json", "html"])?.includes("html");

function page(title, message) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Cairnway</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/css/global.css"></head>
<body><main class="page container empty-page"><img src="/favicon.svg" width="72" height="72" alt="">
<h1 class="h1">${title}</h1><p class="muted">${message}</p><a class="btn primary" href="/">Go to the homepage</a></main></body></html>`;
}

function notFoundHandler(req, res) {
  if (wantsJson(req)) return res.status(404).json({ error: "Not found" });
  return res.status(404).send(page("This path ends here", "The page you asked for does not exist."));
}

// Express recognises an error handler by its four arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const known = err.expose === true || err.code === "LIMIT_FILE_SIZE";
  const status = err.code === "LIMIT_FILE_SIZE" ? 413 : known ? err.status || 400 : 500;
  if (!known) console.error(`${req.method} ${req.path} failed:`, err);
  const message =
    err.code === "LIMIT_FILE_SIZE" ? "The file is larger than 5 MB" : known ? err.message : "Something went wrong on our side. Please try again.";
  if (res.headersSent) return res.end();
  if (wantsJson(req)) return res.status(status).json({ error: message });
  return res.status(status).send(page("Something went wrong", "Please try again in a moment."));
}

module.exports = { asyncHandler, UserError, errorHandler, notFoundHandler };
