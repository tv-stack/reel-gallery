// The gallery's entries: `entries/<slug>.json` with its thumbnail beside it. This module reads them
// and checks each one's shape and thumbnail; index.mjs lists them and validate.mjs also fetches
// and renders the project an entry links to. No dependency: Node 22 only.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

export const ROOT = new URL("..", import.meta.url).pathname;
export const ENTRIES = join(ROOT, "entries");
export const LIMITS = { title: 60, author: 39, description: 200, thumbnailBytes: 200 * 1024, thumbnailWidth: 1280, thumbnailHeight: 720 };
const KEYS = ["title", "author", "description", "url", "thumbnail"];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const AUTHOR = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** Owner, repository and the rest of a GitHub address of a repository, a folder (`/tree/`) or a file (`/blob/`). */
export function parseGitHubUrl(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com") return null;
  const parts = url.pathname.replace(/\.git$/, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length < 2 || !parts.slice(0, 2).every((p) => /^[A-Za-z0-9_.-]+$/.test(p))) return null;
  const [owner, repo, kind, ...rest] = parts;
  if (kind === undefined) return { owner, repo, rest: [], file: false };
  if ((kind === "tree" || kind === "blob") && rest.length) return { owner, repo, rest, file: kind === "blob" };
  return null;
}

/** The kind and size of a JPEG, PNG or WebP picture from its bytes; null for anything else. */
export function imageInfo(bytes) {
  const b = bytes;
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { type: "png", width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    // Walk the markers to the first start of frame.
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const length = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { type: "jpeg", width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      }
      i += 2 + length;
    }
    return null;
  }
  if (b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { type: "webp", width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { type: "webp", width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { type: "webp", width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
    }
  }
  return null;
}

/** The entry files' paths (`entries/*.json`), sorted. */
export const entryFiles = () =>
  existsSync(ENTRIES)
    ? readdirSync(ENTRIES)
        .filter((f) => f.endsWith(".json"))
        .toSorted()
        .map((f) => join(ENTRIES, f))
    : [];

/** Reads and checks one entry: its problems (empty when it is good) and, when it parses, the entry. */
export function readEntry(file) {
  const problems = [];
  const slug = basename(file, ".json");
  if (!SLUG.test(slug)) problems.push(`the file name "${slug}.json" must be lower case letters, digits and dashes`);
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    return { slug, problems: [`not JSON: ${e.message}`], entry: null };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return { slug, problems: ["must be a JSON object"], entry: null };
  for (const key of Object.keys(data)) if (!KEYS.includes(key)) problems.push(`unknown field "${key}" (the fields are ${KEYS.join(", ")})`);
  for (const key of KEYS) if (key !== "description" && (typeof data[key] !== "string" || !data[key].trim())) problems.push(`"${key}" is required (a string)`);
  if (data.description !== undefined && typeof data.description !== "string") problems.push(`"description" must be a string`);
  if (typeof data.title === "string" && data.title.trim().length > LIMITS.title) problems.push(`"title" is longer than ${LIMITS.title} characters`);
  if (typeof data.author === "string" && !AUTHOR.test(data.author)) problems.push(`"author" must be a GitHub user name`);
  if (typeof data.description === "string" && data.description.length > LIMITS.description) problems.push(`"description" is longer than ${LIMITS.description} characters`);
  if (typeof data.url === "string" && !parseGitHubUrl(data.url)) problems.push(`"url" must be the https://github.com address of a public repository, a folder in it, or its scene.ts`);
  if (typeof data.thumbnail === "string") {
    const expected = new RegExp(`^${slug}\\.(?:jpe?g|png|webp)$`);
    if (!expected.test(data.thumbnail)) problems.push(`"thumbnail" must be "${slug}.jpg" (or .png, .webp), beside the entry`);
    else {
      const path = join(ENTRIES, data.thumbnail);
      if (!existsSync(path)) problems.push(`the thumbnail entries/${data.thumbnail} is missing`);
      else {
        const size = statSync(path).size;
        const info = imageInfo(readFileSync(path));
        if (size > LIMITS.thumbnailBytes) problems.push(`the thumbnail is ${Math.ceil(size / 1024)} KB: at most ${LIMITS.thumbnailBytes / 1024} KB`);
        if (!info) problems.push("the thumbnail must be a JPEG, PNG or WebP picture");
        else {
          const ext = data.thumbnail.split(".").pop().replace("jpg", "jpeg");
          if (info.type !== ext) problems.push(`the thumbnail is a ${info.type} named .${data.thumbnail.split(".").pop()}`);
          if (info.width > LIMITS.thumbnailWidth || info.height > LIMITS.thumbnailHeight) problems.push(`the thumbnail is ${info.width}x${info.height}: at most ${LIMITS.thumbnailWidth}x${LIMITS.thumbnailHeight} (640x360 is best)`);
        }
      }
    }
  }
  const entry = problems.length
    ? null
    : { slug, title: data.title.trim(), author: data.author, description: (data.description ?? "").trim(), url: data.url, thumbnail: `entries/${data.thumbnail}` };
  return { slug, problems, entry };
}

/** Pictures in entries/ that no entry names. */
export function strayFiles() {
  if (!existsSync(ENTRIES)) return [];
  const named = new Set(entryFiles().map((f) => basename(f, ".json")));
  return readdirSync(ENTRIES).filter((f) => !f.endsWith(".json") && !named.has(f.replace(/\.[^.]+$/, "")));
}
