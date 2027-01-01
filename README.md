<p align="center">
  <a href="apps/zen-deck/README.md"><img src="apps/zen-deck/icon.png" alt="Zen Deck logo" width="112" height="112" /></a>
  &nbsp;&nbsp;&nbsp;&nbsp;
  <a href="apps/chrome-deck/README.md"><img src="apps/chrome-deck/icon.png" alt="Chrome Deck logo" width="112" height="112" /></a>
</p>

<h1 align="center">Browser Deck</h1>

<p align="center">
  <strong>Two of a kind.</strong><br />
  One tab deck, dealt twice: <strong>Zen Deck</strong> for Zen Browser and <strong>Chrome Deck</strong> for Chrome.
</p>

<p align="center">
  <a href="https://sandercokart.github.io/browser-deck/"><strong>Documentation</strong></a>
  ·
  <a href="https://github.com/SanderCokart/browser-deck/releases/latest">Get Zen Deck</a>
  ·
  <a href="https://chromewebstore.google.com/detail/fbfagdcgnkmanphipeceofighmnmdgee">Get Chrome Deck</a>
  ·
  <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>
</p>

A tab search that does something with your tabs. Press `Alt+F` and everything you have
open is in one deck: tabs, GitHub and GitLab issues and requests, todos and timers.
Search it, filter it, and act on all of it at once.

- **Made for developers.** Issues, pull requests and merge requests get a list of their
  own, with their labels, branches and the issue they belong to.
- **Simple if you want it.** One slider goes from a plain search to the full deck.
- **Two browsers.** [Chrome Deck](apps/chrome-deck/README.md) also gives Chrome the
  sidebar it does not have. [Zen Deck](apps/zen-deck/README.md) works on the sidebar Zen
  already has.

Free and open source, with no account, no analytics and no server of ours. How that works:
[Chrome Deck](https://sandercokart.github.io/browser-deck/chrome-deck/privacy-and-security),
[Zen Deck](https://sandercokart.github.io/browser-deck/zen-deck/privacy-and-security).

<table>
  <tr>
    <th width="50%">
      <img src="apps/zen-deck/public/icon/48.png" alt="" width="24" height="24" align="center" />
      Zen Deck
    </th>
    <th width="50%">
      <img src="apps/chrome-deck/public/icon/48.png" alt="" width="24" height="24" align="center" />
      Chrome Deck
    </th>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/zen-deck/docs/screenshots/dark/search-omnibar.png">
        <img src="apps/zen-deck/docs/screenshots/search-omnibar.png" alt="Zen Deck's omnibar over Zen Browser, with essentials, pins, folders, the space bar, the issue navigator and todos" width="100%" />
      </picture>
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="apps/chrome-deck/docs/screenshots/dark/chrome-search.png">
        <img src="apps/chrome-deck/docs/screenshots/chrome-search.png" alt="Chrome Deck's search over a page in Chrome, with essentials, tabs, the space bar and the issue navigator" width="100%" />
      </picture>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Keep Zen, reach further.</strong> Zen's spaces, folders and essentials stay
      as they are. Zen Deck works with them directly, so what you do in one shows in the
      other at once.
    </td>
    <td width="50%" valign="top">
      <strong>More than Chrome's own tab search.</strong> The full deck over any page, plus a
      side panel with spaces, folders, and pins that remember their page. A tab you are not
      using costs no memory and stays in the list.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Install:</strong> from a file, after changing two settings in Zen. Later updates
      take one click.<br /><br />
      <a href="apps/zen-deck/README.md"><strong>Get started with Zen Deck →</strong></a>
    </td>
    <td width="50%" valign="top">
      <strong>Install:</strong> from the Chrome Web Store, where it is called TabDeck. It
      updates by itself.<br /><br />
      <a href="apps/chrome-deck/README.md"><strong>Get started with Chrome Deck →</strong></a>
    </td>
  </tr>
</table>

## What each one does

|                                                                    | Zen Deck  |          Chrome Deck          |
| :----------------------------------------------------------------- | :-------: | :---------------------------: |
| Search tabs in every space                                         |     ✓     |               ✓               |
| Drag tabs, and act on several at once                              |     ✓     |               ✓               |
| A colour, texture and icon for every space                         |     ✓     |               ✓               |
| `>` commands and filters                                           |     ✓     |               ✓               |
| Timers and todos, with or without a tab                            |     ✓     |               ✓               |
| Colours, tags and names for tabs                                   |     ✓     |               ✓               |
| A list for GitHub and GitLab issues and requests                   |     ✓     |               ✓               |
| AI agents (MCP), off by default                                    |     ✓     |               ✓               |
| Host overrides, for one tab or all                                 |     ✓     | Needs a helper for `https://` |
| Spaces, folders and pins                                           |   Zen's   |            Its own            |
| Folders inside folders                                             |     ✓     |               ✓               |
| Settings sync, and an export file                                  |     ✓     |               ✓               |
| A setup with previews, and a tutorial of what you turned on        |     ✓     |               ✓               |
| Split view                                                         |   Zen's   |    By dragging, as in Zen     |
| Updates                                                            | One click |       By the Web Store        |
| A side panel, and the search as your New Tab page                  |           |               ✓               |
| Issues grouped with their requests, **Open all**, **Pin unpinned** |           |               ✓               |

## Releases

Each twin has its own release line in this repository:

| App         | Tags                | Assets                                                |
| :---------- | :------------------ | :---------------------------------------------------- |
| Zen Deck    | `vX.Y.Z`            | `zen-deck-vX.Y.Z-firefox.zip`, `zen-deck-mcp.mjs`     |
| Chrome Deck | `chrome-deck@X.Y.Z` | `chrome-deck-X.Y.Z-chrome.zip`, `chrome-deck-mcp.mjs` |

All release notes: [Chrome Deck](https://sandercokart.github.io/browser-deck/chrome-deck/releases), [Zen Deck](https://sandercokart.github.io/browser-deck/zen-deck/releases). GitHub's **Latest** badge
always stays on Zen Deck, so look for the `chrome-deck@` tag for Chrome Deck.

> **Looking for `SanderCokart/Zen-Deck`?** This is it, under a new name since Zen
> Deck 5.7.0. Old links still work. Zen Deck 5.6.0 and older cannot find updates
> here: install the latest version by hand once, and your settings are kept.

## Repository

Want to build or change something? Start with the contributing guide of
[Zen Deck](apps/zen-deck/CONTRIBUTING.md) or
[Chrome Deck](apps/chrome-deck/CONTRIBUTING.md). This is a Turborepo + pnpm
workspace; the rules for all of it are in [AGENTS.md](AGENTS.md).

| Path                                                              | What                                                                                         |
| :---------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| [`apps/zen-deck`](apps/zen-deck)                                  | **Zen Deck**: Zen / Firefox extension (MV2), with its MCP server in `mcp/` (port 47652)      |
| [`apps/chrome-deck`](apps/chrome-deck)                            | **Chrome Deck**: Chrome extension (MV3)                                                      |
| [`apps/chrome-mcp`](apps/chrome-mcp)                              | Chrome Deck's standalone MCP server (port 47653)                                             |
| [`apps/chrome-host-helper`](apps/chrome-host-helper)              | The helper program for Chrome Deck's host overrides                                          |
| [`site`](site)                                                    | The [documentation](https://sandercokart.github.io/browser-deck/) for both apps              |
| [`packages/deck`](packages/deck)                                  | `@browser-deck/deck`: the search UI both apps render, with its message protocol and settings |
| [`packages/ui`](packages/ui)                                      | `@browser-deck/ui`: the design system (tokens, primitives, hardware CSS, sounds, theme)      |
| [`packages/core`](packages/core)                                  | `@browser-deck/core`: browser-agnostic logic (ranking, web search, URL reuse, debug logging) |
| `packages/{tsconfig,eslint-config,vitest-config,prettier-config}` | Shared tooling configs                                                                       |
| [`packages/screenshot-harness`](packages/screenshot-harness)      | Vite + Playwright plumbing behind the README screenshots                                     |

```bash
pnpm install       # at the root only: one lockfile for every workspace
pnpm check         # typecheck + lint + test, everywhere
pnpm build         # builds both extensions
pnpm dev:zen       # Zen / Firefox dev build
pnpm dev:chrome    # Chrome dev build
pnpm screenshots   # regenerate README screenshots
pnpm docs:dev      # the documentation site
```

## Credits and license

Both apps grew from **Anton Dobrovinskiy's**
[Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search) (MIT).
Their look and interface sounds come from **Shu Ding's**
[SPEC-01](https://github.com/shuding/spec-01) hardware kit.

MIT. See the license in each app: [Zen Deck](apps/zen-deck/LICENSE),
[Chrome Deck](apps/chrome-deck/LICENSE).
