const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const express = require("express");
const cookieSession = require("cookie-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;

const { getDB, onVercel } = require("./database/db");
const { isProduction, sessionSecret, baseUrl } = require("./lib/config");
const { loadUser, startSession, requireAuth, requireAdmin } = require("./lib/middleware");
const { securityHeaders, rateLimitMiddleware, sameOrigin } = require("./lib/security");
const { asyncHandler, errorHandler, notFoundHandler } = require("./lib/errors");
const { freshRates } = require("./lib/forex");
const { aiConfigured } = require("./lib/ai");
const { emailConfigured } = require("./lib/email");
const store = require("./lib/store");
const carry = require("./lib/carry");
const { mountPages } = require("./lib/pages");
const { version } = require("../package.json");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(securityHeaders);
app.use("/fonts", express.static(path.join(__dirname, "public", "fonts"), { maxAge: "30d" }));
app.use(express.static(path.join(__dirname, "public"), { index: false })); // browsers check for a new version each time
// The page's sliders run the server's own estimate code, so the two always agree.
const estimateCode = `const code = { exports: {} };\n((module) => {\n${fs.readFileSync(path.join(__dirname, "lib", "admitEstimate.js"), "utf8")}\n})(code);\nexport const { estimateAdmission, RULES } = code.exports;\n`;
app.get("/js/admit-math.js", (req, res) => res.type("js").send(estimateCode));
app.use(rateLimitMiddleware(1000, 15 * 60 * 1000));

// Links from Google or an email arrive without the browser's copy of the account.
const googleConfigured = () => !carry.active() && Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

// Health and capabilities. Registered before sessions so it works even when
// the server is missing its secret.
app.get("/api/status", asyncHandler(async (req, res) => {
  const db = getDB();
  const storeProblem = await store.problem();
  const count = (table) => db.prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get();
  res.json({
    ok: true,
    version,
    durable: !onVercel() || (store.enabled() && !storeProblem),
    // Written for the site's owner. It never holds a secret.
    problem: storeProblem,
    googleCallback: googleConfigured() ? `${baseUrl()}/auth/google/callback` : null,
    features: { ai: aiConfigured(), email: !carry.active() && emailConfigured(), google: googleConfigured() },
    data: {
      universities: count("universities"),
      courses: count("courses"),
      countries: count("countries"),
      scholarships: count("scholarships"),
    },
  });
}));

app.use(
  cookieSession({
    name: "cairnway",
    keys: [sessionSecret()],
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: "lax",
    secure: isProduction(),
    httpOnly: true,
  }),
);
app.use(sameOrigin);
carry.mountCarry(app);
app.use(express.json({ limit: "1mb" }));
app.use(["/api", "/auth"], (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(["/api", "/auth"], store.syncUser, loadUser);

mountPages(app);

if (googleConfigured()) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${baseUrl()}/auth/google/callback`,
      },
      (accessToken, refreshToken, profile, done) => {
        require("./routes/auth").googleUser(profile).then((user) => done(null, user), done);
      },
    ),
  );
}

// Google sends the state back, which ties the reply to this browser.
app.get("/auth/google", (req, res, next) => {
  if (!googleConfigured()) return res.redirect("/login?error=google_not_configured");
  req.session.oauthState = require("crypto").randomUUID();
  return passport.authenticate("google", { scope: ["profile", "email"], session: false, state: req.session.oauthState })(req, res, next);
});
app.get("/auth/google/callback", (req, res, next) => {
  const expected = req.session.oauthState;
  req.session.oauthState = undefined;
  if (!googleConfigured()) return res.redirect("/login?error=google_not_configured");
  if (!expected || req.query.state !== expected) return res.redirect("/login?error=google_failed");
  return passport.authenticate("google", { session: false }, (err, user) => {
    if (err || !user) {
      if (err) console.error("Google sign-in failed:", err.message);
      return res.redirect("/login?error=google_failed");
    }
    startSession(req, res, user);
    return res.redirect(user.onboarding_done ? "/dashboard" : "/onboarding");
  })(req, res, next);
});

app.use("/auth", require("./routes/auth"));
app.use("/api/profile", requireAuth, require("./routes/profile"));
app.use("/api/resumes", requireAuth, require("./routes/resumes"));
app.use("/api/portfolios", requireAuth, require("./routes/portfolio"));
app.use("/api/universities", require("./routes/universities"));
app.use("/api/courses", require("./routes/courses"));
app.use("/api/predictions", requireAuth, require("./routes/predictions"));
app.use("/api/finance", freshRates, require("./routes/finance"));
app.use("/api/scholarships", require("./routes/scholarships"));
app.use("/api/countries", freshRates, require("./routes/countries"));
app.use("/api/community", require("./routes/community"));
app.use("/api/budget", requireAuth, require("./routes/budget"));
app.use("/api/loans", requireAuth, require("./routes/loans"));
app.use("/api/shortlist", requireAuth, require("./routes/shortlist"));
app.use("/api/notifications", requireAuth, require("./routes/notifications"));
app.use("/api/admin", requireAdmin, require("./routes/admin"));

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  getDB();
  app.listen(port, () => console.log(`Cairnway is running at http://localhost:${port}`));
}

module.exports = { app };
