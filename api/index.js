// Vercel entry point. A start-up failure is logged in full for the owner and
// answered with a short message that gives visitors no internals.
let app;
try {
  app = require("../app/server").app;
} catch (err) {
  console.error("Cairnway could not start:", err);
  app = (req, res) => {
    res.statusCode = 503;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Cairnway is not set up correctly yet. The site owner can find the reason in the deployment logs.");
  };
}

module.exports = app;
