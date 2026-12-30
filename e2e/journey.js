/**
 * One made-up student uses the whole site in a real browser.
 *
 *   npm run test:browser             checks every step
 *   npm run test:servers             the same journey, across three servers that share nothing
 *   npm run screenshots              the same journey, and saves docs/images/*.png
 *
 * It needs Chrome. Set CHROME_PATH if yours is somewhere unusual.
 */
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "cairnway-e2e-"));
Object.assign(process.env, { DB_PATH: ":memory:", UPLOAD_DIR: temporary, SESSION_SECRET: "browser-test-only", CAIRNWAY_OFFLINE: "1" });
for (const name of ["VERCEL", "NODE_ENV", "KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "GEMINI_API_KEY", "OPENAI_API_KEY", "HUGGINGFACE_API_KEY", "FIRECRAWL_API_KEY", "SMTP_HOST", "GOOGLE_CLIENT_ID", "CLOUDINARY_CLOUD_NAME", "BASE_URL"]) process.env[name] = "";
const { startServers } = require("./many-servers");
const { makePdf, SAMPLE_RESUME } = require("../tests/make-pdf");

const SHOOT = process.argv.includes("--screenshots");
const MANY = process.argv.includes("--servers");
const IMAGES = path.join(__dirname, "..", "docs", "images");

async function startOne() {
  const { app } = require("../app/server");
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const stop = () => {
    server.closeAllConnections();
    server.close();
  };
  return { base: `http://127.0.0.1:${server.address().port}`, stop };
}

async function main() {
  const { base, stop } = MANY ? await startServers() : await startOne();
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", baseURL: base });
  // The landscape follows the clock, so pictures are always taken at eleven in the morning.
  if (SHOOT) await context.addInitScript("Date.prototype.getHours = () => 11; Date.prototype.getMinutes = () => 0;");
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const problems = [];
  page.on("console", (m) => m.type() === "error" && problems.push(`${page.url()}: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.stack || e.message}`));

  const open = async (url) => {
    await page.goto(url);
    await page.waitForFunction(() => !document.querySelector("[aria-busy=true]"));
  };
  const shoot = async (name, options = {}) => {
    if (!SHOOT) return;
    await page.waitForFunction(() => !document.querySelector("#toasts p"));
    await page.evaluate(() => (document.documentElement.scrollTo({ top: 0, behavior: "instant" }), document.fonts.ready));
    await page.screenshot({ path: path.join(IMAGES, `${name}.png`), ...options });
  };
  const says = (text) => page.locator("#toasts p", { hasText: text }).first().waitFor();
  const step = async (name, work) => {
    await work();
    console.log(`ok  ${name}`);
  };

  await step("the homepage says what Cairnway is and counts the catalogue", async () => {
    await page.goto("/");
    await page.getByRole("heading", { level: 1, name: "Plan your degree abroad" }).waitFor();
    await page.locator("#globe canvas").waitFor();
    await page.waitForLoadState("networkidle");
    await shoot("home");
    await page.locator("[data-count=courses]").scrollIntoViewIfNeeded();
    await page.locator("[data-count=courses]", { hasText: "13,720" }).waitFor();
  });
  await step("a new student signs up and fills in a profile", async () => {
    await page.goto("/dashboard");
    await page.waitForURL("**/login?next=%2Fdashboard");
    await page.goto("/register");
    await page.getByLabel("Name").fill("Asha Example");
    await page.getByLabel("Email").fill("asha@example.com");
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    const next = async (title) => {
      await page.getByRole("heading", { level: 1, name: title }).waitFor();
    };
    const go = () => page.locator("#next").click();
    await next("Academics");
    await page.getByLabel("University").fill("Example Institute of Technology");
    await page.getByLabel("Field of study").fill("Computer Science");
    await page.getByLabel("GPA or percentage").fill("8.6");
    await page.getByLabel("Graduation year").fill("2026");
    await page.getByLabel("10th marks").fill("91");
    await page.getByLabel("12th marks").fill("88.4");
    await page.getByLabel("12th stream").selectOption("science");
    await go();
    await next("Tests");
    await page.getByLabel("IELTS overall").fill("7.5");
    await page.getByLabel("GRE total").fill("322");
    await go();
    await next("Work and projects");
    await page.getByLabel("Work experience").fill("14");
    await page.getByLabel("Projects").fill("3");
    await page.getByLabel("Research papers").fill("1");
    await go();
    await next("Where and what");
    await page.getByLabel("Degree").selectOption("MS");
    await page.getByLabel("Start year").fill("2027");
    await page.getByText("United States", { exact: true }).click();
    await page.getByText("United Kingdom", { exact: true }).click();
    await go();
    await next("Money");
    await page.getByLabel("Family income").fill("14");
    await page.getByLabel("Savings").fill("18");
    await go();
    await next("Resume");
    await page.setInputFiles("input[type=file]", { name: "asha-resume.pdf", mimeType: "application/pdf", buffer: makePdf(SAMPLE_RESUME) });
    await says("review is ready");
    await go();
    await page.waitForURL("**/dashboard");
    await page.getByRole("heading", { name: "Next stone" }).waitFor();
  });
  await step("courses are estimated together and shortlisted", async () => {
    await open("/predict");
    for (const [words, name] of [["computer carnegie", "Carnegie Mellon"], ["data texas dallas", "Dallas"], ["computer georgia institute", "Georgia Institute"]]) {
      await page.locator("#search").fill(words);
      await page.locator("#found li", { hasText: name }).first().getByRole("button", { name: "Add" }).click();
    }
    await page.getByRole("button", { name: "Estimate these" }).click();
    await page.getByRole("heading", { name: "Your list, from safe to dream" }).waitFor();
    for (let i = 0; i < 3; i += 1) {
      await page.locator("[data-keep]").nth(i).click();
      await page.locator("[data-keep]", { hasText: "On your shortlist" }).nth(i).waitFor();
    }
    await page.getByRole("button", { name: "See why" }).first().click();
    await page.getByRole("dialog").getByText("Starting point", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
  });
  await step("the list answers when scores change", async () => {
    const one = page.locator("[data-one]"), before = await one.textContent();
    await page.locator("#lab [name=bachelors_gpa]").fill("5");
    if ((await one.textContent()) === before) throw new Error("the estimates did not move");
    await page.getByRole("button", { name: "Back to my profile" }).click();
    if ((await one.textContent()) !== before) throw new Error("the estimates did not return");
  });
  await step("a course shows its estimate and accepts a result", async () => {
    await open("/course-detail?id=2114401101");
    await page.getByRole("button", { name: "Estimate my chances" }).click();
    await page.getByRole("heading", { name: "Your admit estimate" }).waitFor();
    await page.evaluate(() => scrollTo(0, 0));
    await shoot("estimate");
    await page.locator("#peers circle").first().waitFor();
    await page.getByRole("button", { name: "After 4 years" }).click();
    await page.locator("#free [name=savings]").fill("100");
    await page.locator("#against").evaluate((el) => scrollTo(0, el.offsetTop - 90));
    if (SHOOT) await page.screenshot({ path: path.join(IMAGES, "course.png") });
    await page.getByRole("button", { name: "Add your result" }).click();
    await page.getByText("Admitted", { exact: true }).click();
    await page.getByRole("button", { name: "Add result" }).click();
    await says("listed");
  });
  await step("universities can be searched, opened and saved", async () => {
    await open("/universities");
    await page.getByLabel("Name or city").fill("boston");
    await page.locator("#list li", { hasText: "Boston University" }).first().getByRole("button").click();
    await says("on your shortlist");
    await shoot("universities");
    await open("/university-detail?slug=carnegie-mellon-university");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await says("Saved");
  });
  await step("fields and universities are plotted", async () => {
    await open("/courses");
    await page.getByRole("tab", { name: "Fields compared" }).click();
    await page.getByLabel("Find a field").fill("statistics");
    await page.locator(".ranges a", { hasText: "Statistics" }).first().waitFor();
    await open("/universities");
    await page.getByRole("tab", { name: "Cost against selectivity" }).click();
    await page.locator("#map-form [name=state]").selectOption("TX");
    await page.locator("#dots circle").first().waitFor();
  });
  await step("countries are compared", async () => {
    await open("/countries");
    await page.locator("#table table").waitFor();
    await shoot("countries");
    await page.locator("#weights [name=living]").fill("10");
    for (const name of ["stay", "hours", "visa"]) await page.locator(`#weights [name=${name}]`).fill("0");
    await page.locator("#ranking li:first-child", { hasText: "Japan" }).waitFor();
    await open("/country-detail?code=japan");
    await page.locator("dd", { hasText: "Not published" }).waitFor();
    await open("/country-detail?code=uk");
    await page.getByText("Official visa page").waitFor();
    await open("/earning?code=uk");
    await page.getByLabel("Pay an hour").fill("13");
    await page.getByText("a month before tax").waitFor();
  });
  await step("cards move along the shortlist and stay there", async () => {
    await open("/shortlist");
    await page.locator("[data-move]").first().selectOption("Applying");
    await page.locator("[data-column=Applying] article").waitFor();
    await page.locator("[data-column=Researching] [data-edit]").first().click();
    await page.locator("#note textarea").fill("Deadline 15 January. Ask for two references.");
    await page.getByRole("button", { name: "Save note" }).click();
    await page.getByText("Deadline 15 January").waitFor();
    await page.waitForLoadState("networkidle");
    await open("/shortlist");
    await page.locator("[data-column=Applying] article").waitFor();
    await page.getByText("Deadline 15 January").waitFor();
    await page.getByRole("heading", { name: "Side by side" }).waitFor();
    await page.locator(".abreast tbody tr").nth(2).waitFor();
    await shoot("shortlist", { fullPage: true });
  });
  await step("a scholarship is saved", async () => {
    await open("/scholarships?view=matched");
    await page.locator("[data-save]").first().click();
    await says("Saved");
    await shoot("scholarships");
  });
  await step("loans and monthly budgets are tracked", async () => {
    await open("/finance");
    await page.getByRole("button", { name: "Save as my largest loan" }).click();
    await says("largest loan");
    await page.locator("#chart svg").waitFor();
    await shoot("loan");
    await page.getByRole("button", { name: "Keep these terms" }).click();
    await page.locator("[data-rate='8.5'][data-years='10']").click();
    await page.getByText("The sliders would cost").waitFor();
    await page.getByRole("tab", { name: "Lenders" }).click();
    await page.locator("#lenders li").first().waitFor();
    await page.getByRole("tab", { name: "Living costs" }).click();
    await page.locator("#plan select").selectOption("germany");
    await page.getByRole("button", { name: "Work it out" }).click();
    await page.getByText("Living costs a month").waitFor();
    await page.getByRole("tab", { name: "My loans" }).click();
    await page.getByRole("button", { name: "Add a loan" }).click();
    await page.getByLabel("Lender").fill("Example Bank");
    await page.getByLabel("Amount when").fill("1200000");
    await page.getByLabel("Interest rate, %").fill("10.5");
    await page.getByRole("button", { name: "Add loan" }).click();
    await page.getByRole("button", { name: "Record a payment" }).click();
    await page.getByLabel("Date").fill("2026-12-05");
    await page.getByRole("button", { name: "Save payment" }).click();
    await page.getByText("Last payment 5 Dec 2026").waitFor();
    await page.getByRole("tab", { name: "My months" }).click();
    await page.getByRole("button", { name: "Add a month" }).click();
    await page.getByLabel("Rent").fill("650");
    await page.getByRole("button", { name: "Save month" }).click();
    await page.locator("#months td").first().waitFor();
  });
  await step("typed text is shown as text, never run", async () => {
    await open("/community");
    await page.getByRole("button", { name: "Write a post" }).click();
    await page.getByLabel("Title").fill("Ask your bank early <img src=x onerror=alert(1)>");
    await page.getByLabel("Your post").fill("Mine took nine working days.");
    await page.getByRole("button", { name: "Post", exact: true }).click();
    await page.getByText("<img src=x onerror=alert(1)>").waitFor();
  });
  await step("the plan is complete", async () => {
    await open("/dashboard");
    await page.getByRole("heading", { name: "Every stone is placed" }).waitFor();
    await shoot("dashboard");
    await open("/resume");
    await shoot("resume");
  });
  await step("nothing runs off the side of a phone", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const url of ["/", "/dashboard", "/profile", "/resume", "/portfolio", "/universities", "/courses", "/course-detail?id=2114401101", "/countries", "/country-detail?code=uk", "/earning", "/predict", "/shortlist", "/scholarships", "/finance", "/community", "/notifications", "/sources", "/onboarding"]) {
      await open(url);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      if (width > 390) throw new Error(`${url} is ${width}px wide on a 390px phone`);
      if (url === "/dashboard") await shoot("phone-dashboard");
      if (url === "/finance") {
        await page.locator("#chart svg").waitFor();
        await shoot("phone-loan");
      }
    }
  });
  await step("the account can be erased", async () => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await open("/profile");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.getByLabel("Your email").fill("asha@example.com");
    await page.getByRole("button", { name: "Delete everything" }).click();
    await page.waitForURL(`${base}/`);
  });
  await step("the browser reported no errors", async () => {
    if (problems.length) throw new Error(problems.join("\n"));
  });
  await browser.close();
  stop();
}

main()
  .catch((err) => {
    console.error(`FAILED: ${err.stack || err.message}`);
    process.exitCode = 1;
  })
  .finally(() => {
    fs.rmSync(temporary, { recursive: true, force: true });
    process.exit();
  });
