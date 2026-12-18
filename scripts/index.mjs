// Makes index.json, the list Reel Studio's Gallery reads, from the entries: every good entry, by
// slug. `--check` writes nothing and fails when an entry has a problem, a picture is left over, or
// index.json is not what the entries make (CI runs it on every pull request).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { entryFiles, readEntry, ROOT, strayFiles } from "./entries.mjs";

const check = process.argv.includes("--check");
const entries = [];
let failed = false;
for (const file of entryFiles()) {
  const { problems, entry } = readEntry(file);
  if (problems.length) {
    failed = true;
    console.error(`${relative(ROOT, file)}:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  } else entries.push(entry);
}
for (const f of strayFiles()) {
  failed = true;
  console.error(`entries/${f}: no entry names it (an entry's thumbnail has the entry's name)`);
}
const text = `${JSON.stringify({ version: 1, entries }, null, 2)}\n`;
const path = join(ROOT, "index.json");
if (check) {
  const current = existsSync(path) ? readFileSync(path, "utf8") : "";
  // On a pull request the index may lag its new entries (it is made again on main); a check that
  // only the entries' shapes count passes `--entries`.
  if (!process.argv.includes("--entries") && current !== text) {
    failed = true;
    console.error("index.json is not up to date: run node scripts/index.mjs");
  }
  console.log(`${entries.length} good entries${failed ? ", with problems above" : ""}`);
  process.exit(failed ? 1 : 0);
}
writeFileSync(path, text);
console.log(`index.json: ${entries.length} entries`);
process.exit(failed ? 1 : 0);
