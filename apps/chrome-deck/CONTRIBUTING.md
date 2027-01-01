# Contributing to Chrome Deck

[← Chrome Deck](README.md)

Chrome Deck is `apps/chrome-deck` in the Browser Deck monorepo. The map of the
code is in [AGENTS.md](AGENTS.md); the rules for the whole repository are in the
[root AGENTS.md](../../AGENTS.md).

## Build it

You need Node.js, pnpm and Chrome 130 or newer.

```bash
git clone https://github.com/SanderCokart/browser-deck.git
cd browser-deck
pnpm install            # at the root only: one lockfile for the monorepo
cd apps/chrome-deck
pnpm build
```

Then open `chrome://extensions`, turn on **Developer mode**, choose **Load
unpacked** and pick `apps/chrome-deck/.output/chrome-mv3`.

Your own build has the Chrome Web Store's extension id, from any folder: the
manifest `key` (`shared/extension-key.ts`) fixes it. GitHub releases have it too, so
Chrome sees them all as one extension, with one set of tabs and shortcuts, and
cannot run two of them in the same profile. Only the store's own upload goes
without the key: `pnpm zip:store`.

## Work on it

| Command                 | What it does                                                                       |
| :---------------------- | :--------------------------------------------------------------------------------- |
| `pnpm dev`              | Live-reloading build                                                               |
| `pnpm check`            | Types, ESLint and tests. Run it before you commit                                  |
| `pnpm verify:commands`  | The `>` commands in a real Chromium                                                |
| `pnpm verify:reuse`     | Reuse tab: links from other apps and from pages                                    |
| `pnpm verify:split`     | Split view, compared with what Chromium shows                                      |
| `pnpm verify:tabs`      | Each space's last tab, `Ctrl+W` on pins, a tab's search engine, tag search         |
| `pnpm verify:backup`    | Export, import and settings sync                                                   |
| `pnpm verify:tutorial`  | The whole tutorial, step by step                                                   |
| `pnpm verify:host-tabs` | Host overrides of a single tab. Changes nothing on your computer                   |
| `pnpm verify:hosts`     | Host overrides with the installed helper. **On Windows it writes to the registry** |
| `pnpm verify:mcp`       | The MCP server with a real extension                                               |

## How it works in Chrome

Zen Deck can use Zen's own spaces and pins. Chrome has none, and gives an
extension far less room. Most of the design follows from these limits.

**Chrome has no spaces, essentials or sleeping pins, so Deck keeps the list
itself.** Spaces, folders, pins and names are Deck's own data. A Chrome tab
exists only while a Deck tab is loaded. A Deck tab is live in one window; other
windows show a placeholder page with its last picture.

**Unloading removes the Chrome tab.** Chrome's `tabs.discard` is not used. The
row in Deck's list is the record. Chrome also cannot create a tab that starts
unloaded.

**Nothing can draw over Chrome's own interface.** The search is the extension's
popup page in a frame, put into the page you are on. It covers the page area
only, and cannot run on `chrome://` pages or in the Web Store. The toolbar popup
stands in there, at most 800×600.

**`Ctrl+W` can only be replaced by the user.** A page cannot cancel it, and
Chrome refuses it as a suggested key. Once bound, Chrome no longer closes the
tab, so Deck's handler has to do it for every tab. Unbound, Chrome closes the tab
before Deck hears of it, so a pin that browsed away cannot go back to its page first.

**Chrome picks the next tab when one closes.** It shows the neighbour on the strip,
which can be of another space, and only then hears where Deck wants to go. Deck skips
a tab that is no longer on screen when its turn comes, or that space would come back
on the wrong one.

**Sounds need a click that the frame never gets.** The background plays them
through an offscreen document.

**Tab names are Deck's.** Chrome puts the page's title back, so the strip is left
alone.

## Where things are

| Path                                   | Holds                                                                            |
| :------------------------------------- | :------------------------------------------------------------------------------- |
| `entrypoints/`                         | Background, overlay, popup, side panel, New Tab, settings, timer popup           |
| `features/deck-state/`                 | The tab list: a pure reducer, storage, and the part that keeps Chrome in step    |
| `features/sidebar/`                    | The side panel                                                                   |
| `features/deck/`                       | Answers the search's messages                                                    |
| `features/forge/`                      | GitHub and GitLab: names, labels, target branches                                |
| `features/hosts/`                      | Host overrides. The helper is [`apps/chrome-host-helper`](../chrome-host-helper) |
| `features/bridge/`                     | The connection for AI agents. The server is [`apps/chrome-mcp`](../chrome-mcp)   |
| `features/timers/`, `features/todos/`  | Timer windows and background alarms                                              |
| `screenshots/`, `scripts/`             | Screenshots, recordings, checks and the release script                           |
| [`packages/deck`](../../packages/deck) | The search both apps share                                                       |

## Screenshots and recordings

They come from a mocked copy of the interface with demo data, never from a real
browser.

```bash
pnpm screenshots        # docs/screenshots/, and dark/ for the dark theme
pnpm screenshots:dev    # look at one scene: http://127.0.0.1:4178/screenshots/index.html?scene=sidebar
pnpm recordings         # docs/gifs/ and docs/recordings/ (needs ffmpeg)
pnpm store:screenshots  # store/screenshots/, 1280×800
```

Add a still in `screenshots/capture.spec.ts` and a recording in
`scripts/record-videos.mjs`. The READMEs use GIFs, because GitHub does not show
videos from the repository.

## Release

1. Write the notes in `docs/releases/vX.Y.Z.md` with the
   [release-notes skill](../../.cursor/skills/release-notes/SKILL.md). Every
   release uses that format, patches too.
2. Commit everything. The script refuses a dirty working tree.
3. Preview, then release:

   ```bash
   pnpm release patch --dry-run --notes-file docs/releases/vX.Y.Z.md
   pnpm release patch --notes-file docs/releases/vX.Y.Z.md
   pnpm release minor --title "Short phrase" --notes-file docs/releases/vX.Y.Z.md
   ```

The script raises the version, builds, checks the manifest, tags
`chrome-deck@X.Y.Z`, and publishes the zip with `chrome-deck-mcp.mjs`.

- It publishes a prerelease. Add `--full` for a full release.
- It never marks a release as GitHub's **Latest**. That stays on Zen Deck, whose
  older versions look there for updates.
- The texts for the Chrome Web Store are in [store/listing.md](store/listing.md).
  A new permission needs a line there, in the
  [privacy policy](../../site/public/privacy/index.html) and in
  [Privacy and security](../../site/chrome-deck/privacy-and-security.md).
