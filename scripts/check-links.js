/**
 * Lists links in the reference files that do not answer. It never fails the
 * build: some official sites refuse automated visitors but open in a browser.
 */
const { readJson } = require("../app/database/reference");

function collectLinks() {
  const links = new Map();
  const add = (url, where) => url && links.set(url, [...(links.get(url) || []), where]);
  for (const c of readJson("countries.json").countries) {
    add(c.visa_application_url, `${c.name}: visa page`);
    add(c.indian_embassy_url, `${c.name}: embassy`);
    for (const [name, rule] of Object.entries(c.rules)) add(rule.source, `${c.name}: ${name}`);
  }
  for (const s of readJson("scholarships.json").scholarships) add(s.application_url, s.name);
  for (const l of readJson("lenders.json").lenders) add(l.apply_url, l.name);
  return links;
}

async function check(url) {
  try {
    const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; cairnway-link-check)" }, signal: AbortSignal.timeout(20000) });
    return response.ok ? null : `HTTP ${response.status}`;
  } catch (err) {
    return err.cause?.code || err.name;
  }
}

async function main() {
  const queue = [...collectLinks()];
  const total = queue.length;
  const broken = [];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const [url, where] = queue.shift();
      const problem = await check(url);
      if (problem) broken.push([where.join(", "), url, problem]);
    }
  }));
  console.log(`### Links\n\n${total - broken.length} of ${total} answered.${broken.length ? " Open these in a browser:\n\n| Where | Link | Reply |\n| --- | --- | --- |" : ""}`);
  for (const row of broken.sort()) console.log(`| ${row.join(" | ")} |`);
}

if (require.main === module) main();
module.exports = { collectLinks };
