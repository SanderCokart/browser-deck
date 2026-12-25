import { defineConfig, type DefaultTheme } from "vitepress";

const REPO = "https://github.com/SanderCokart/browser-deck";
const PRIVACY = "https://sandercokart.github.io/browser-deck/privacy/";

/** Links in the MCP READMEs, which the site shows too, that point into the repository. */
const REPO_LINKS: Record<string, string> = {
  "../chrome-deck/README.md": "/chrome-deck/",
  "../zen-deck/mcp/README.md": "/zen-deck/ai-agents",
  "../README.md": "/zen-deck/",
  "../README.md#install": "/zen-deck/install",
  "../../chrome-mcp/README.md": "/chrome-deck/ai-agents",
};

/** GitHub's own rule for heading links, so a link works there and here. */
const slugify = (text: string) =>
  encodeURIComponent(
    text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-"),
  );

type Page = [text: string, page: string];

function sidebar(app: string, groups: [string, Page[]][]): DefaultTheme.SidebarItem[] {
  return groups.map(([text, pages]) => ({
    text,
    items: pages.map(([label, page]) => ({ text: label, link: `/${app}/${page}` })),
  }));
}

const DEEPER: [string, Page[]] = [
  "Developers",
  [
    ["Issues and requests", "issues-and-requests"],
    ["Host overrides", "host-overrides"],
    ["AI agents (MCP)", "ai-agents"],
  ],
];
const EVERYDAY: Page[] = [
  ["Filters and commands", "filters-and-commands"],
  ["Todos and timers", "todos-and-timers"],
  ["Names, colours and tags", "mark-tabs"],
  ["Settings and looks", "settings"],
];

export default defineConfig({
  base: "/browser-deck/",
  title: "Browser Deck",
  description:
    "Tab search, spaces, timers, todos and a GitHub and GitLab navigator for Chrome and Zen Browser.",
  cleanUrls: true,
  srcExclude: ["_shared/**"],
  // The privacy policy is a plain page: the Chrome Web Store links to its address.
  ignoreDeadLinks: [/\/privacy\//],
  head: [
    ["link", { rel: "icon", type: "image/png", href: "/browser-deck/media/chrome-deck/icon.png" }],
  ],
  sitemap: { hostname: "https://sandercokart.github.io/browser-deck/" },
  markdown: {
    anchor: { slugify },
    config(md) {
      md.core.ruler.push("repo-links", (state) => {
        for (const token of state.tokens.flatMap((block) => block.children ?? [])) {
          if (token.type !== "link_open") continue;
          const target = REPO_LINKS[token.attrGet("href") ?? ""];
          if (target) token.attrSet("href", target);
        }
      });
    },
  },
  themeConfig: {
    nav: [
      { text: "Chrome Deck", link: "/chrome-deck/", activeMatch: "^/chrome-deck/" },
      { text: "Zen Deck", link: "/zen-deck/", activeMatch: "^/zen-deck/" },
      {
        text: "Download",
        items: [
          { text: "Chrome Deck", link: `${REPO}/releases?q=tag%3Achrome-deck%401&expanded=true` },
          { text: "Zen Deck", link: `${REPO}/releases/latest` },
        ],
      },
      {
        text: "Release notes",
        items: [
          { text: "Chrome Deck", link: "/chrome-deck/releases" },
          { text: "Zen Deck", link: "/zen-deck/releases" },
        ],
      },
    ],
    sidebar: {
      "/chrome-deck/": sidebar("chrome-deck", [
        [
          "Chrome Deck",
          [
            ["What it does", ""],
            ["Install and set up", "install"],
            ["The search", "search"],
            ["The side panel", "side-panel"],
            ["Pins, spaces and folders", "organise"],
          ],
        ],
        ["Everyday use", EVERYDAY],
        DEEPER,
        [
          "Good to know",
          [
            ["Privacy and security", "privacy-and-security"],
            ["Questions and limits", "questions"],
            ["Release notes", "releases"],
          ],
        ],
      ]),
      "/zen-deck/": sidebar("zen-deck", [
        [
          "Zen Deck",
          [
            ["What it does", ""],
            ["Install and set up", "install"],
            ["The search", "search"],
            ["Tabs, spaces and folders", "organise"],
          ],
        ],
        ["Everyday use", EVERYDAY],
        DEEPER,
        [
          "Good to know",
          [
            ["Privacy and security", "privacy-and-security"],
            ["Questions", "questions"],
            ["Release notes", "releases"],
          ],
        ],
      ]),
    },
    outline: { level: [2, 3] },
    search: { provider: "local" },
    socialLinks: [{ icon: "github", link: REPO }],
    editLink: { pattern: `${REPO}/edit/main/site/:path`, text: "Improve this page" },
    footer: {
      message: `Free and open source, MIT license. <a href="${PRIVACY}">Privacy policy</a> · <a href="${REPO}/issues">Support</a> · <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>`,
      copyright:
        "Chrome Deck is listed as TabDeck for Google Chrome™. Google Chrome is a trademark of Google LLC. This project is not made or endorsed by Google.",
    },
  },
});
