// Checks that the projects entries link to are real: the repository is public and reachable, the
// address holds a scene.ts (or scene.tsx), and that scene renders a frame with reel. Pass entry
// files (`entries/<slug>.json`), `--all`, or `--since <ref>` (the entries added or changed since
// that commit, as a pull request's check does). It downloads the project's folder the way Reel Studio
// pulls it (code, JSON and public/ files) into a temporary folder and runs `reel still` there.
//
// Environment: REEL_BIN, the command that runs reel (default `npx --yes @js-stack/reel`);
// REEL_CHROME, the browser reel draws in; GITHUB_TOKEN, optional, for the REST API's higher limit.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { entryFiles, parseGitHubUrl, readEntry, ROOT } from "./entries.mjs";

const ENTRY_NAMES = ["scene.ts", "scene.tsx"];
const TEXT = /\.(?:[cm]?[jt]sx?|json)$/i;
const SKIP = /(?:^|\/)(?:node_modules|\.git|\.reel|out|dist)(?:\/|$)/;
const LIMITS = { files: 300, bytes: 64 * 1024 * 1024 };
const headers = { accept: "application/vnd.github+json", "user-agent": "reel-gallery-check", ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };

async function api(path) {
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (res.status === 404 || res.status === 422) return null;
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`);
  return res.json();
}

/** The project an entry links to, in a new folder: its path, and the composition file in it. */
async function pull(url) {
  const src = parseGitHubUrl(url);
  if (!src) throw new Error(`not a GitHub address: ${url}`);
  const repo = await api(`/repos/${src.owner}/${src.repo}`);
  if (!repo) throw new Error(`${src.owner}/${src.repo} is not reachable (missing or private)`);
  if (repo.private) throw new Error(`${src.owner}/${src.repo} is private`);
  let ref = repo.default_branch;
  let path = "";
  let tree = null;
  if (!src.rest.length) tree = await api(`/repos/${src.owner}/${src.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  for (let n = 1; !tree && n <= Math.min(src.rest.length, 4); n++) {
    const candidate = src.rest.slice(0, n).join("/");
    tree = await api(`/repos/${src.owner}/${src.repo}/git/trees/${encodeURIComponent(candidate)}?recursive=1`);
    if (tree) [ref, path] = [candidate, src.rest.slice(n).join("/")];
  }
  if (!tree) throw new Error(`no branch or tag of ${url}`);
  const blobs = new Map(tree.tree.filter((i) => i.type === "blob").map((i) => [i.path, i]));
  const folder = src.file ? dirname(path).replace(/^\.$/, "") : path.replace(/\/+$/, "");
  const prefix = folder ? `${folder}/` : "";
  const entry = src.file ? path : ENTRY_NAMES.map((e) => prefix + e).find((p) => blobs.has(p));
  if (!entry || !blobs.has(entry)) throw new Error(`no scene.ts at the top of ${folder || "the repository"}${tree.truncated ? " (the repository is too big to list: link its folder)" : ""}`);
  const files = [...blobs.values()].filter((i) => {
    if (!i.path.startsWith(prefix)) return false;
    const rel = i.path.slice(prefix.length);
    return !SKIP.test(rel) && !rel.split("/").at(-1).startsWith(".") && (rel.startsWith("public/") || TEXT.test(rel));
  });
  const bytes = files.reduce((n, i) => n + (i.size ?? 0), 0);
  if (files.length > LIMITS.files || bytes > LIMITS.bytes) throw new Error(`the project has ${files.length} files, ${Math.round(bytes / 1048576)} MB: at most ${LIMITS.files} files and 64 MB`);
  const dir = mkdtempSync(join(tmpdir(), "reel-gallery-"));
  for (const i of files) {
    const res = await fetch(`https://raw.githubusercontent.com/${src.owner}/${src.repo}/${ref.split("/").map(encodeURIComponent).join("/")}/${i.path.split("/").map(encodeURIComponent).join("/")}`);
    if (!res.ok) throw new Error(`could not download ${i.path} (${res.status})`);
    const out = join(dir, i.path.slice(prefix.length));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  }
  return { dir, entry: entry.slice(prefix.length) };
}

/** Renders one frame of the scene with reel; throws its error. */
function render(dir, entry) {
  const [cmd, ...args] = (process.env.REEL_BIN ?? "npx --yes @js-stack/reel").split(" ");
  const out = execFileSync(cmd, [...args, "still", entry, "--frame", "0", "-o", "frame.png", "--no-daemon", "--json"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180_000 });
  const result = JSON.parse(out.trim().split("\n").at(-1));
  if (!result.ok) throw new Error(`reel: ${result.error?.code}: ${result.error?.message}`);
}

const since = process.argv.includes("--since") ? process.argv[process.argv.indexOf("--since") + 1] : null;
const changed = () =>
  execFileSync("git", ["diff", "--name-only", "--diff-filter=AM", `${since}...HEAD`, "--", "entries/"], { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter((f) => /^entries\/[^/]+\.json$/.test(f))
    .map((f) => join(ROOT, f));
const files = process.argv.includes("--all") ? entryFiles() : since ? changed() : process.argv.slice(2).filter((a) => a.endsWith(".json")).map((f) => resolve(f));
let failed = false;
for (const file of files) {
  const name = relative(ROOT, file);
  const { problems, entry } = readEntry(file);
  if (problems.length) {
    failed = true;
    console.error(`${name}:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    continue;
  }
  let pulled;
  try {
    pulled = await pull(entry.url);
    render(pulled.dir, pulled.entry);
    console.log(`ok   ${name}: ${entry.url} renders`);
  } catch (e) {
    failed = true;
    const detail = e.stdout ? `${e.message}\n${e.stdout}` : e.message;
    console.error(`FAIL ${name}: ${entry.url}\n  ${detail.trim().split("\n").join("\n  ")}`);
  } finally {
    if (pulled) rmSync(pulled.dir, { recursive: true, force: true });
  }
}
if (!files.length) console.log("no entries to check");
process.exit(failed ? 1 : 0);
