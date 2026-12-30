/** Prints one version's section of CHANGELOG.md. Usage: node scripts/release-notes.js v1.0.0 */
const fs = require("node:fs");
const path = require("node:path");

function notesFor(changelog, tag) {
  const version = String(tag).replace(/^v/, "");
  const section = changelog.split(/^## /m).find((s) => s.startsWith(`${version} `) || s.startsWith(`${version}\n`));
  if (!section) throw new Error(`CHANGELOG.md has no section for ${version}`);
  return section.slice(section.indexOf("\n") + 1).trim();
}

if (require.main === module) {
  const { version } = require("../package.json");
  const tag = process.argv[2] || `v${version}`;
  if (tag !== `v${version}`) throw new Error(`The tag is ${tag}, but package.json says ${version}`);
  console.log(notesFor(fs.readFileSync(path.join(__dirname, "..", "CHANGELOG.md"), "utf8"), tag));
}

module.exports = { notesFor };
