/**
 * Runs the app the way a serverless host can: separate processes, each with
 * its own temporary folder, taking turns to answer. Nothing one of them keeps
 * is there for the next request, which is what makes this worth testing.
 */
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const START = `
  const { app } = require(${JSON.stringify(path.join(__dirname, "..", "app", "server.js"))});
  process.on("disconnect", () => process.exit());
  const server = app.listen(0, "127.0.0.1", () => process.send(server.address().port));
`;

async function startServers(count = 3, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cairnway-servers-"));
  const secret = require("node:crypto").randomBytes(32).toString("hex");
  const servers = await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const home = path.join(root, String(i));
      fs.mkdirSync(home);
      const child = spawn(process.execPath, ["-e", START], {
        stdio: ["ignore", "ignore", "inherit", "ipc"],
        env: { ...process.env, DB_PATH: "", UPLOAD_DIR: "", TMPDIR: home, VERCEL: "1", CAIRNWAY_OFFLINE: "1", SESSION_SECRET: secret, ...extra },
      });
      const port = await new Promise((resolve, reject) => {
        child.once("message", resolve);
        child.once("exit", (code) => reject(new Error(`A server stopped early with code ${code}`)));
      });
      return { child, port };
    }),
  );
  let turn = 0;
  const proxy = http.createServer((req, res) => {
    const { port } = servers[(turn += 1) % servers.length];
    const headers = { ...req.headers, "x-forwarded-proto": "https" };
    const onward = http.request({ host: "127.0.0.1", port, method: req.method, path: req.url, headers }, (reply) => {
      res.writeHead(reply.statusCode, reply.headers);
      reply.pipe(res);
    });
    onward.on("error", () => res.destroy());
    req.pipe(onward);
  });
  await new Promise((resolve) => {
    proxy.listen(0, "127.0.0.1", resolve);
  });
  return {
    base: `http://localhost:${proxy.address().port}`,
    stop() {
      proxy.closeAllConnections();
      proxy.close();
      for (const { child } of servers) child.kill();
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

module.exports = { startServers };
