/** Reads a public web page through Firecrawl, so this server never opens an address a visitor typed. */
const configured = () => Boolean(process.env.FIRECRAWL_API_KEY);

async function readPage(url) {
  const response = await fetch("https://api.firecrawl.dev/v1/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["markdown"] }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`Page reader: HTTP ${response.status}`);
  const { data = {} } = await response.json();
  return { markdown: String(data.markdown || ""), title: String(data.metadata?.title || "") };
}

module.exports = { configured, readPage };
