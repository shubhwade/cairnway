const fs = require("fs");
const path = require("path");

const carry = require("./carry");

const VIEWS = path.join(__dirname, "..", "views");

/** Every page inside the app shell. `open` pages can be read without an account. */
const PAGES = {
  dashboard: { title: "Your plan" },
  onboarding: { title: "Set up your plan" },
  profile: { title: "Profile" },
  resume: { title: "Resume check" },
  portfolio: { title: "Portfolio check" },
  universities: { title: "Universities", open: true },
  "university-detail": { title: "University", open: true, nav: "universities" },
  courses: { title: "Courses", open: true },
  "course-detail": { title: "Course", open: true, nav: "courses" },
  countries: { title: "Countries", open: true },
  "country-detail": { title: "Country guide", open: true, nav: "countries" },
  earning: { title: "Working while you study", open: true },
  predict: { title: "Admit estimate" },
  shortlist: { title: "Shortlist" },
  scholarships: { title: "Scholarships", open: true },
  finance: { title: "Loans and budget", open: true },
  community: { title: "Community", open: true },
  notifications: { title: "Notifications" },
  sources: { title: "Sources and methods", open: true },
  admin: { title: "Administration" },
};
const DOORS = { login: "Sign in", register: "Create your account", "reset-password": "Choose a new password" };

const read = (name) => fs.readFileSync(path.join(VIEWS, `${name}.html`), "utf8");
const fill = (layout, values) => layout.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);

const cache = new Map();
function render(name) {
  if (cache.has(name)) return cache.get(name);
  const page = PAGES[name];
  const nav = page?.nav || name;
  const html = fill(read(page ? "layout" : "door"), { name, accounts: carry.active() ? "browser" : "server", title: page ? page.title : DOORS[name], main: read(name) })
    .replace(`href="/${nav}" data-nav`, `href="/${nav}" data-nav aria-current="page"`);
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) cache.set(name, html);
  return html;
}

function mountPages(app) {
  const send = (res, html) => {
    res.setHeader("Cache-Control", "no-store");
    res.type("html").send(html);
  };
  app.get(["/", "/landing"], (req, res) => send(res, read("landing")));
  for (const name of Object.keys(DOORS)) app.get(`/${name}`, (req, res) => send(res, render(name)));
  for (const [name, page] of Object.entries(PAGES)) {
    app.get(`/${name}`, (req, res) => {
      if (!page.open && !req.session?.userId) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
      return send(res, render(name));
    });
  }
  app.get("/home", (req, res) => res.redirect(req.session?.userId ? "/dashboard" : "/login"));
}

module.exports = { mountPages, PAGES, DOORS };
