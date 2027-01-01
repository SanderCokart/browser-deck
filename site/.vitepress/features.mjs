// Every feature of both apps, in one place. The site's complexity slider shows
// it, and `pnpm docs:features` writes it into both READMEs.
//
// level: the first preset that has it. 0 Simple, 1 Enhanced, 2 Pro, 3 Dev.
// A value can be { chrome, zen } when the apps differ; `only` limits it to one.

export const PRESETS = [
  { name: "Simple", line: "A list and a fast search. Nothing else in your way." },
  { name: "Enhanced", line: "Adds timers, folders in the search and links that reuse a tab." },
  { name: "Pro", line: "The full-window deck, with spaces, todos and colours." },
  { name: "Dev", line: "Everything: issues and requests, tags, host overrides and AI agents." },
];

export const GROUPS = [
  {
    title: "Find anything",
    items: [
      {
        title: "Search every space at once",
        text: {
          chrome: "By title, address or the name you gave a tab, loaded or not.",
          zen: "By title, address or the name you gave a tab.",
        },
        level: 0,
        page: "search",
      },
      {
        title: "Filters",
        text: "Narrow the list while you type.",
        sub: [
          "`status:red`",
          "`is:todo`",
          "`space:Work`",
          "`in:Folder`",
          "`timer:on`",
          "`tag:Bug`",
          "`ref:#123`",
          "`-word`",
        ],
        level: 0,
        page: "filters-and-commands#filters",
      },
      {
        title: "Web search from the same field",
        text: "Google, DuckDuckGo, Bing, Brave, Kagi, Startpage or Ecosia. Addresses open directly.",
        level: 0,
        page: "search#search-the-web",
      },
      {
        title: "The search as your New Tab page",
        text: "Every new tab opens on everything you have.",
        level: 0,
        page: "search#new-tab",
        only: "chrome",
      },
      {
        title: "Full-window deck",
        text: "Tabs, issues, todos and timers side by side.",
        level: 2,
        page: "search",
      },
    ],
  },
  {
    title: "GitHub and GitLab",
    items: [
      {
        title: "Detects your work",
        text: "Issues, pull requests and merge requests, on github.com, gitlab.com and your own server.",
        level: 0,
        page: "issues-and-requests",
        sub: [
          "`#` lists issues",
          "`!` lists requests",
          "`ref:#123` shows an issue with its requests",
        ],
      },
      {
        title: { chrome: "Names your tickets for you", zen: "Names a ticket with one key" },
        text: {
          chrome: "`ISSUE: #123 - …`, `PR: #45 - …`, `MR: !88 - …`.",
          zen: "`Alt+R` writes `ISSUE: #123 - …`, `PR: #45 - …` or `MR: !88 - …`.",
        },
        level: 0,
        page: "issues-and-requests#names",
      },
      {
        title: "A navigator of their own",
        text: "Grouped by project, beside your tabs.",
        sub: {
          chrome: [
            "Requests under the issue they belong to",
            "Or by target branch",
            "Sort by number or by recent use",
            "Open all, and Pin unpinned",
          ],
          zen: [
            "Requests under their target branch",
            "Sort by number or by recent use",
            "File them into Zen folders with one button",
          ],
        },
        level: 3,
        page: "issues-and-requests#the-navigator",
      },
      {
        title: "Labels and target branches",
        text: "Read from the page and shown on the row.",
        level: 3,
        page: "issues-and-requests#labels-and-branches",
      },
    ],
  },
  {
    title: "Keep tabs in order",
    items: [
      {
        title: "Side panel",
        text: "Your tab list, always in view: essentials, pins, folders, tabs and spaces.",
        level: 0,
        page: "side-panel",
        only: "chrome",
      },
      {
        title: "Drag to organise",
        text: "Pin, reorder, file into folders, or move to another space.",
        level: 0,
        page: { chrome: "side-panel#drag-to-organise", zen: "organise#drag-tabs" },
      },
      {
        title: "Split view",
        text: "Drop a tab on another one to see both side by side.",
        level: 0,
        page: "side-panel#split-view",
        only: "chrome",
      },
      {
        title: "Pins that remember their page",
        text: {
          chrome: "Close one and it unloads. After a restart it is back on the page it remembers.",
          zen: "Change the page a pin or essential goes back to.",
        },
        level: { chrome: 0, zen: 1 },
        page: "organise#pins",
      },
      {
        title: "Essentials",
        text: {
          chrome: "Up to twelve tiles, shared by every space.",
          zen: "Rename them, which Zen itself does not offer.",
        },
        level: { chrome: 0, zen: 2 },
        page: "organise#essentials",
      },
      {
        title: "Spaces",
        text: {
          chrome: "The side panel is one space; Alt+F lists every space's tabs.",
          zen: "Your Zen spaces, in the search.",
        },
        sub: ["A colour and texture for each", "2,212 icons, any emoji or your own image"],
        level: { chrome: 0, zen: 2 },
        page: "organise#spaces",
      },
      {
        title: "Folders",
        text: {
          chrome: "Folders inside folders, for pins and for normal tabs.",
          zen: "Folders inside folders, as in Zen.",
        },
        level: { chrome: 0, zen: 1 },
        page: "organise#folders",
      },
      {
        title: "Several tabs at once",
        text: "Pick with `Ctrl`- or `Shift`-click, then act on all of them.",
        sub: {
          chrome: [
            "Copy all links",
            "Close or unload",
            "Pin",
            "Duplicate",
            "Move to a folder",
            "Bookmark",
          ],
          zen: ["Copy all links", "Close", "Pin", "Duplicate", "Move to a folder", "Bookmark"],
        },
        level: { chrome: 0, zen: 1 },
        page: "organise#several-tabs-at-once",
      },
      {
        title: "Reuse an open tab",
        text: "A link from Slack or your mail opens the tab you already have, not a copy.",
        level: 1,
        page: "organise#reuse-an-open-tab",
      },
      {
        title: "Reopen closed tabs",
        text: "Unloaded ones too.",
        level: 0,
        page: "side-panel#right-click",
        only: "chrome",
      },
    ],
  },
  {
    title: "Act on many tabs",
    items: [
      {
        title: "Commands",
        text: "`>close * search` closes every match. You see which tabs before you run it.",
        sub: [
          "`>close` `>delete` `>open` `>reload`",
          "`>group` `>space` `>dedupe`",
          "`>todo` `>done` `>timer` `>alarm`",
          "`>fold` `>unfold` `>clear-todos`",
        ],
        level: 0,
        page: "filters-and-commands#commands",
      },
      {
        title: "Quick actions",
        text: "Choose the buttons on each row, and make your own.",
        sub: [
          "A timer of a set length",
          "A tag or a colour",
          "Duplicate or close",
          "Your own name and icon",
        ],
        level: 0,
        page: "mark-tabs#quick-actions",
      },
      {
        title: "Copy link",
        text: "One click on a row.",
        level: 0,
        page: "mark-tabs#quick-actions",
      },
    ],
  },
  {
    title: "Remember why it is open",
    items: [
      {
        title: "Your own names",
        text: "`Alt+R` renames a tab, and the search finds it by that name.",
        level: 0,
        page: "mark-tabs#names",
      },
      {
        title: "Timers",
        text: "Written the way you say it.",
        sub: [
          "`45m`, `friday at 5pm`",
          "Repeating: `every weekday at 9am`",
          "A notification that opens the tab",
          "Without a tab: `>alarm stretch in 20m`",
        ],
        level: 1,
        page: "todos-and-timers#timers",
      },
      {
        title: "Todos",
        text: "Mark a tab, or type one: `@call Sam in 20m`.",
        level: 2,
        page: "todos-and-timers#todos",
      },
      {
        title: "Status colours",
        text: "Red, orange or green. You decide what they mean.",
        level: 2,
        page: "mark-tabs#colours",
      },
      {
        title: "Tags",
        text: "Your own coloured tags on issues and requests.",
        level: 3,
        page: "mark-tabs#tags",
      },
    ],
  },
  {
    title: "Make it yours",
    items: [
      {
        title: "Complexity slider",
        text: "Four presets, and a switch for every feature.",
        level: 0,
        page: "settings#complexity",
      },
      {
        title: "Setup",
        text: "Eight short steps to make it yours, with a preview of every choice.",
        level: 0,
        page: "install#set-it-up",
      },
      {
        title: "Tutorial",
        text: "A tour of what you have turned on, where you try things yourself.",
        level: 0,
        page: "settings#tutorial",
      },
      {
        title: "Look",
        text: "Shape it until it fits.",
        sub: [
          "Light, dark or system",
          "Your own colours",
          "Transparency",
          "Font size and density",
          "Gaps",
          "Opening animation",
        ],
        level: 0,
        page: "settings#look",
      },
      {
        title: "Sound",
        text: "Clicks and chimes like a real device, or silence.",
        level: 0,
        page: "settings#sound",
      },
      {
        title: "Export and import",
        text: {
          chrome: "Everything in one file, for another account or as a backup.",
          zen: "Settings, tags and todos in one file, for another account or as a backup.",
        },
        level: 0,
        page: {
          chrome: "settings#move-to-another-browser-or-account",
          zen: "settings#move-to-another-computer-or-account",
        },
      },
      {
        title: "Settings sync",
        text: {
          chrome:
            "The same settings, quick actions and tags in every Chrome with your account. Off until you turn it on.",
          zen: "The same settings, tags and space themes in every Zen with your account. Off until you turn it on.",
        },
        level: 0,
        page: "settings#sync-your-settings",
      },
    ],
  },
  {
    title: "For development",
    items: [
      {
        title: "Host overrides",
        text: {
          chrome:
            "Send a hostname to another server, for one tab or for all. `https://` needs a helper program.",
          zen: "Send a hostname to another server, for one tab or for all. No helper, nothing decrypted.",
        },
        level: 3,
        page: "host-overrides",
      },
      {
        title: "AI agents (MCP)",
        text: {
          chrome: "27 tools for Claude, Cursor and others. Off until you turn it on.",
          zen: "23 tools for Claude, Cursor and others. Off until you turn it on.",
        },
        level: 3,
        page: "ai-agents",
      },
    ],
  },
];

/** The groups for one app ("chrome" or "zen"), with every { chrome, zen } value picked. */
export function featuresFor(app) {
  const pick = (value) =>
    value && typeof value === "object" && !Array.isArray(value) ? value[app] : value;
  return GROUPS.map((group) => ({
    title: group.title,
    items: group.items
      .filter((item) => !item.only || item.only === app)
      .map((item) => ({
        title: pick(item.title),
        text: pick(item.text),
        sub: pick(item.sub) ?? [],
        level: pick(item.level),
        page: pick(item.page),
      })),
  }));
}
