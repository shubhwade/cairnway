/**
 * Starts the real app on a free port with an in-memory database. Tests never
 * touch the network or the clock's date, so they give the same result anywhere.
 */
process.env.DB_PATH = ":memory:";
process.env.SESSION_SECRET = "test-secret-not-used-anywhere-else";
process.env.CAIRNWAY_OFFLINE = "1";
process.env.UPLOAD_DIR = require("node:fs").mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "cairnway-test-"));
for (const name of ["VERCEL", "VERCEL_ENV", "NODE_ENV", "KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN", "GEMINI_API_KEY", "OPENAI_API_KEY", "HUGGINGFACE_API_KEY", "FIRECRAWL_API_KEY", "SMTP_HOST",
  "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "CLOUDINARY_CLOUD_NAME", "ADMIN_EMAIL", "BASE_URL"]) {
  // An empty value also stops a developer's own .env from filling it in.
  process.env[name] = "";
}

const { after } = require("node:test");
const PASSWORD = "correct horse battery";

async function startApp() {
  const { app } = require("../app/server");
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

/** A tiny browser: keeps cookies, sends JSON, never follows redirects. */
function browser(base) {
  const jar = new Map();
  async function request(method, path, body, headers = {}) {
    const form = body instanceof FormData;
    const response = await fetch(base + path, {
      method,
      redirect: "manual",
      headers: {
        Accept: "application/json",
        Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(body && !form ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: form ? body : body && JSON.stringify(body),
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await response.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      // Pages are HTML.
    }
    return { status: response.status, headers: response.headers, data };
  }
  return {
    jar,
    request,
    get: (path, headers) => request("GET", path, null, headers),
    post: (path, body = {}, headers) => request("POST", path, body, headers),
    put: (path, body = {}) => request("PUT", path, body),
    del: (path) => request("DELETE", path),
  };
}

/** Registers a made-up student and returns their browser. */
async function signUp(base, email = "asha@example.com", name = "Asha Example") {
  const client = browser(base);
  const { status, data } = await client.post("/auth/register", { email, password: PASSWORD, name });
  if (status !== 200) throw new Error(`Sign-up failed: ${status} ${JSON.stringify(data)}`);
  return client;
}

module.exports = { startApp, browser, signUp, PASSWORD };
