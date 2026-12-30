/** A Redis REST service small enough to read: the commands app/lib/store.js uses. */
const http = require("node:http");
const { after } = require("node:test");

async function startFakeRedis() {
  const data = new Map();
  const hash = (key) => {
    if (!data.has(key)) data.set(key, new Map());
    return data.get(key);
  };
  const commands = {
    GET: (key) => data.get(key) ?? null,
    SET: (key, value, mode) => (mode === "NX" && data.has(key) ? null : (data.set(key, value), "OK")),
    DEL: (...keys) => keys.filter((k) => data.delete(k)).length,
    HGET: (key, field) => data.get(key)?.get(field) ?? null,
    HMGET: (key, ...fields) => fields.map((f) => data.get(key)?.get(f) ?? null),
    HSET: (key, ...pairs) => {
      for (let i = 0; i < pairs.length; i += 2) hash(key).set(pairs[i], pairs[i + 1]);
      return pairs.length / 2;
    },
    HDEL: (key, field) => Number(data.get(key)?.delete(field) || false),
    HGETALL: (key) => [...(data.get(key) || [])].flat(),
  };
  const state = { data, failing: false, readOnly: false, seen: [] };
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const [name, ...args] = JSON.parse(body);
    state.seen.push(name);
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== "Bearer test-token") {
      res.statusCode = 401;
      return res.end(JSON.stringify({ error: "WRONGPASS invalid or missing auth token" }));
    }
    if (state.readOnly && !/GET/.test(name)) {
      res.statusCode = 400;
      return res.end(JSON.stringify({ error: `NOPERM this user has no permissions to run the '${name.toLowerCase()}' command` }));
    }
    if (state.failing) {
      res.statusCode = 500;
      return res.end(JSON.stringify({ error: "unavailable" }));
    }
    return res.end(JSON.stringify({ result: commands[name](...args) }));
  });
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });
  state.url = `http://127.0.0.1:${server.address().port}`;
  return state;
}

module.exports = { startFakeRedis };
