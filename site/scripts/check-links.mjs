// Checks the built site: every internal link, anchor, picture and clip exists.
// Also the links to the site in the READMEs and release notes.
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../.vitepress/dist", import.meta.url));
const BASE = "/browser-deck/";
const ids = new Map();
const problems = [];

/** The file a URL path is served from, as GitHub Pages does it. */
function fileFor(urlPath) {
  const file = path.join(dist, decodeURIComponent(urlPath));
  for (const candidate of [file, `${file}.html`, path.join(file, "index.html")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return undefined;
}

function idsOf(file) {
  if (!ids.has(file)) {
    ids.set(
      file,
      new Set([...readFileSync(file, "utf8").matchAll(/ id="([^"]+)"/g)].map((m) => m[1])),
    );
  }
  return ids.get(file);
}

const pages = globSync("**/*.html", { cwd: dist });
for (const page of pages) {
  const html = readFileSync(path.join(dist, page), "utf8");
  const here = new URL(BASE + page.replaceAll("\\", "/"), "https://site.test");
  for (const [, link] of html.matchAll(/ (?:href|src|poster)="([^"]+)"/g)) {
    const url = new URL(link.replaceAll("&amp;", "&"), here);
    if (url.origin !== here.origin) continue;
    if (!url.pathname.startsWith(BASE)) {
      problems.push(`${page}: ${link} leaves ${BASE}`);
      continue;
    }
    const target = fileFor(url.pathname.slice(BASE.length));
    if (!target) problems.push(`${page}: ${link} does not exist`);
    else if (
      url.hash &&
      target.endsWith(".html") &&
      !idsOf(target).has(decodeURIComponent(url.hash.slice(1)))
    ) {
      problems.push(`${page}: ${link} has no such heading`);
    }
  }
}

const repo = path.join(dist, "../../..");
const SITE = /https:\/\/sandercokart\.github\.io\/browser-deck\/([^)\s"#]*)(?:#([^)\s"]+))?/g;
for (const file of [
  "README.md",
  ...globSync("apps/*/{README.md,docs/releases/*.md}", { cwd: repo }),
]) {
  for (const [link, to = "", hash] of readFileSync(path.join(repo, file), "utf8").matchAll(SITE)) {
    const target = fileFor(to);
    if (!target) problems.push(`${file}: ${link} does not exist`);
    else if (hash && !idsOf(target).has(hash))
      problems.push(`${file}: ${link} has no such heading`);
  }
}

if (problems.length) {
  console.error([...new Set(problems)].join("\n"));
  process.exit(1);
}
console.log(`Links are fine on ${pages.length} pages.`);
