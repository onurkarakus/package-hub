// Prints the CHANGELOG.md section of one version, for the GitHub Release notes.
//
//   node scripts/release-notes.mjs          the version in package.json
//   node scripts/release-notes.mjs 1.4.0    another version
//
// The section starts at "## [1.4.0] - 2026-12-07" and ends before the next
// "## " heading. It must exist, carry a date and have some text, so a release
// cannot go out with empty or "Unreleased" notes.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2] ?? JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const lines = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8").split(/\r?\n/);

const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const heading = new RegExp(`^## \\[${escaped}\\](.*)$`);
const start = lines.findIndex((line) => heading.test(line));
if (start === -1) {
  console.error(`CHANGELOG.md has no "## [${version}]" section. Add one before releasing.`);
  process.exit(1);
}
if (!/^\s*-\s*\d{4}-\d{2}-\d{2}\s*$/.test(lines[start].match(heading)[1])) {
  console.error(`The CHANGELOG.md section for ${version} has no date. Write it as "## [${version}] - YYYY-MM-DD".`);
  process.exit(1);
}
let end = lines.findIndex((line, index) => index > start && /^## /.test(line));
if (end === -1) {
  end = lines.length;
}
const body = lines.slice(start + 1, end).join("\n").replace(/\n{3,}/g, "\n\n").trim();
if (body === "") {
  console.error(`The CHANGELOG.md section for ${version} is empty.`);
  process.exit(1);
}
process.stdout.write(`${body}\n`);
