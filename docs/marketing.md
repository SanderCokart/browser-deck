# Browser Deck marketing kit

One tab deck for two browsers. **Zen Deck** is the Zen/Firefox app
(`apps/zen-deck`), **Chrome Deck** is the Chrome app (`apps/chrome-deck`);
both render the shared search UI from `@browser-deck/deck`. Copy below is
for the GitHub repo description and announcements. Keep feature claims in step
with the app READMEs.

## Names

| Thing           | Name                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Repository      | `SanderCokart/browser-deck` (renamed from `Zen-Deck`; links redirect)                                           |
| Family          | Browser Deck                                                                                                    |
| Zen/Firefox app | Zen Deck (package `zen-deck`, releases `vX.Y.Z`)                                                                |
| Chrome app      | Chrome Deck (package `chrome-deck`, releases `chrome-deck@X.Y.Z`)                                               |
| Release assets  | `zen-deck-vX.Y.Z-firefox.zip`, `zen-deck-mcp.mjs` (kept for installed installs), `chrome-deck-X.Y.Z-chrome.zip` |
| npm scopes      | `@browser-deck/{core,deck,ui,...}` (unchanged by the rename)                                                    |

Both releases ship their MCP twin attached (`zen-deck-mcp.mjs` / `chrome-deck-mcp.mjs`): one agent can drive the same Deck in either browser.

## What each one stands for

- **Zen Deck: keep Zen, reach further.** Zen's sidebar is good. Zen Deck adds
  search over every space, timers, todos and commands, and replaces nothing.
- **Chrome Deck: a tab search that does something with your tabs.** Chrome's own
  search finds an open tab and stops there. Lead with the full deck, then the
  GitHub and GitLab navigator, then the complexity slider that keeps it simple for
  everyone else. The side panel ("leave Chrome's tabs behind") comes after that.
- **Mainly for developers**, and usable by anyone at the Simple preset.

## Loglines

- **Browser Deck** (both): two extensions for people with too many tabs, one for
  Zen and one for Chrome.
- **Zen Deck**: every tab of every space, in one deck.
- **Chrome Deck**: a tab search that does something with your tabs.

## Store listing: Chrome Deck

The store name is **TabDeck for Google Chrome™**. All store texts, the permission
reasons and the screenshots to upload are in
[`apps/chrome-deck/store/listing.md`](../apps/chrome-deck/store/listing.md). Keep
them there only.

**Promo video:** the MP4s in `apps/chrome-deck/docs/recordings/` (`sidebar-drag`,
`space-switch`, `search-typing`, `command-close`).

## GitHub repository

**Description:**

Browser Deck — Zen Deck for Zen/Firefox and Chrome Deck for Chrome: one tab-search deck (spaces, pins, timers, todos, issue navigator) for two browsers.

**Topics:** `zen-browser`, `firefox-extension`, `chrome-extension`,
`tab-manager`, `productivity`, `browser-extension`

## Announcement skeletons

Fill `<version>`, `<tagline>` and the GIF/screenshot link from the release
notes (`apps/zen-deck/docs/releases/`, `apps/chrome-deck/docs/releases/`);
the release-announce skill (`.cursor/skills/release-announce`) turns a
shipped Zen Deck release into the full kit. Keep claims inside
Chrome Deck's known limits (`site/chrome-deck/questions.md`).

**X thread (Zen Deck or Chrome Deck):**

> `<App> <version> — <tagline>.`
> One deck, two browsers: the Browser Deck tab search now lives in <Zen/Chrome> too.
> <Highlight 1, with GIF>
> <Highlight 2, with GIF>
> Free and open source (MIT). <link>

**LinkedIn:**

> Zen Deck/Chrome Deck `<version>` is out: `<tagline>`. <Two sentences on the
> headline change and who it helps, with a screenshot.> Browser Deck is the
> monorepo behind both — one shared search UI, two browsers. <link>

**Discord / community:**

> 👋 `<App> <version>` — `<tagline>` is live. Highlights: <bullets>.
> Grab it: <link>. Feedback welcome in <channel>; known limits are listed
> in the release notes.

## What not to claim

- Host overrides in Chrome Deck are not "built in" for `https://` or for a single
  tab: those need a helper program. Never leave out that the helper decrypts the
  listed hostnames of a single-tab route.
- Chrome Deck does not hide Chrome's tab strip.
- Neither app is "zero permissions" or "never online". Say what they do connect
  to, as in each app's `privacy-and-security.md` under `site/`.
- Chrome Deck cannot rename Chrome's tab strip, overlay `chrome://` pages,
  or create a tab that starts unloaded (a returning pin loads briefly).
- Zen Deck cannot be published on AMO (privileged experiment APIs);
  sideloading only. Chrome Deck installs unpacked today; Web Store wording
  changes only once the listing is live.
