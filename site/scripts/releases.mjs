// Writes a "Release notes" page per app, from the releases on GitHub:
// site/chrome-deck/releases.md and site/zen-deck/releases.md (not committed).
// Each release gets its date, what changed in a few words, and a link to its notes.
import { existsSync, writeFileSync } from "node:fs";

const API = "https://api.github.com/repos/SanderCokart/browser-deck/releases?per_page=100";
const MAX_CHANGES = 6;
const APPS = [
  {
    dir: "chrome-deck",
    name: "Chrome Deck",
    prefix: "chrome-deck@",
    intro:
      "Every release of Chrome Deck, newest first. [Update by hand](./install#update) to get the latest.",
  },
  {
    dir: "zen-deck",
    name: "Zen Deck",
    prefix: "v",
    intro:
      "Every release of Zen Deck, newest first. The extension [tells you](./install#update) when there is a new one.",
  },
];
/** Said once above the versions it is about. */
const MAJOR_NOTES = {
  "zen-deck": {
    4: "Zen Deck was called **Zen Tab Search** up to and including version 4.",
    3: "Version 3 was only published as canaries: early builds to try things out.",
  },
};

async function fetchReleases() {
  const releases = [];
  const token = process.env.GITHUB_TOKEN;
  for (let page = 1; ; page += 1) {
    const response = await fetch(`${API}&page=${page}`, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
    const batch = await response.json();
    releases.push(...batch.filter((release) => !release.draft));
    if (batch.length < 100) return releases;
  }
}

/** Plain text for a Markdown line: no tags or links, and nothing Vue would read as code. */
function clean(text) {
  return text
    .replace(/<code>(.*?)<\/code>/g, "`$1`")
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(`[^`]*`)/)
    .map((part) =>
      part.startsWith("`") ? part : part.replace(/</g, "&lt;").replace(/\{\{/g, "&#123;&#123;"),
    )
    .join("");
}

const firstSentence = (text) => /^.*?[.!?](?=\s+[A-Z]|$)/.exec(text)?.[0] ?? text;

/** The changes a release names itself: its highlights, else its entries, else its bullets. */
function changesOf(body) {
  const highlights = /^## Highlights\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(body)?.[1];
  const leads = (text) => [...text.matchAll(/^[-*] +\*\*(.+?)\*\*/gm)].map((match) => match[1]);
  const found = [
    highlights && leads(highlights),
    [...body.matchAll(/<summary>\s*<strong>(.*?)<\/strong>/g)].map((match) => match[1]),
    // One bold line between plain ones does not stand for the whole release.
    leads(body).length > 1 && leads(body),
    [...body.matchAll(/^[-*] +(.+)$/gm)].map((match) => firstSentence(match[1])),
  ].find((list) => list?.length);
  // No list at all: the first sentence of the text says what the release is.
  const prose = body.split("\n").find((line) => /^[A-Z]/.test(line));
  return (found ?? (prose ? [firstSentence(prose)] : [])).map((change) => {
    const text = clean(change).replace(/[.:]$/, "");
    return text.charAt(0).toUpperCase() + text.slice(1);
  });
}

/** Older canaries start with a status block, such as "Broken: host overrides do not work". */
function splitStatus(body) {
  const block = /<!-- release-status -->([\s\S]*?)<!-- \/release-status -->/.exec(body);
  const status = block && /\*\*Status:\s*[^\p{L}]*(.+?)\*\*/u.exec(block[1])?.[1];
  return {
    status: status && !/no known issues/i.test(status) ? clean(status) : undefined,
    text: block ? body.replace(block[0], "") : body,
  };
}

function entry(app, release, latest) {
  const version = release.tag_name.slice(app.prefix.length);
  const slogan = release.name?.split(" — ")[1];
  const { status, text } = splitStatus((release.body ?? "").replace(/\r/g, ""));
  const changes = changesOf(text);
  const more = changes.length - MAX_CHANGES;
  const date = new Date(release.published_at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return [
    `### ${version}${slogan ? ` · ${clean(slogan)}` : ""} {#v${version.replaceAll(".", "-")}}`,
    [
      date,
      ...(release === latest ? ["**Latest**"] : []),
      ...(release.prerelease ? ["Early build"] : []),
      `[Read the release notes](${release.html_url})`,
    ].join(" · "),
    ...(status ? [`_${status}._`] : []),
    changes
      .slice(0, MAX_CHANGES)
      .concat(more > 0 ? [`and ${more} more`] : [])
      .map((change) => `- ${change}`)
      .join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function pageFor(app, releases) {
  const own = releases
    .filter((release) => release.tag_name.startsWith(app.prefix))
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
  const latest = own.find((release) => !release.prerelease) ?? own[0];
  const majors = Map.groupBy(own, (release) =>
    Number.parseInt(release.tag_name.slice(app.prefix.length), 10),
  );
  return [
    "---\ntitle: Release notes\neditLink: false\n---",
    "# Release notes",
    app.intro,
    ...[...majors].flatMap(([major, list]) => [
      `## ${app.name} ${major}`,
      ...(MAJOR_NOTES[app.dir]?.[major] ? [MAJOR_NOTES[app.dir][major]] : []),
      ...list.map((release) => entry(app, release, latest)),
    ]),
  ].join("\n\n");
}

const fileOf = (app) => new URL(`../${app.dir}/releases.md`, import.meta.url);
try {
  const releases = await fetchReleases();
  for (const app of APPS) writeFileSync(fileOf(app), `${pageFor(app, releases)}\n`);
  console.log(`Release pages ready, ${releases.length} releases.`);
} catch (error) {
  // Never publish a site without them. On your own computer, work on with what is there.
  if (process.env.CI) throw error;
  console.warn(`Could not read the releases: ${error.message}`);
  for (const app of APPS) {
    if (existsSync(fileOf(app))) continue;
    writeFileSync(
      fileOf(app),
      "# Release notes\n\nGitHub could not be reached when this page was made.\n",
    );
  }
}
