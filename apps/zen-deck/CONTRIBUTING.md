# Contributing to Zen Deck

[← Zen Deck](README.md)

Thanks for your interest. Zen Deck is `apps/zen-deck` in the Browser Deck
monorepo. Before you add a feature, read [AGENTS.md](AGENTS.md) for the map of the
code and the rules, or [architecture.md](architecture.md) for the longer story.
The rules for the whole repository are in the [root AGENTS.md](../../AGENTS.md).

## Build it

You need Node.js, pnpm and Zen Browser.

```bash
git clone https://github.com/SanderCokart/browser-deck.git
cd browser-deck
pnpm install            # at the root only: one lockfile for the monorepo
cd apps/zen-deck
pnpm build
```

This writes `.output/zen-deck-demo-firefox.zip`. Install it like a
[release](README.md#install).

## Work on it

```bash
pnpm dev
```

Then load it in Zen:

1. Set `extensions.experiments.enabled` to `true` in `about:config` and restart.
2. Open `about:debugging` → **This Firefox** → **Load Temporary Add-on…**.
3. Pick `.output/firefox-mv2/manifest.json`.

The build updates while you work. For debug logs, put `WXT_DEBUG=true` in
`.env.local`.

| Command             | What it does                                                           |
| :------------------ | :--------------------------------------------------------------------- |
| `pnpm check`        | Types, ESLint and tests. Run it before you open a pull request         |
| `pnpm verify:zen`   | Checks the extension in the real Zen Browser, with a throwaway profile |
| `pnpm lint:web-ext` | Builds, then runs Mozilla's add-on linter                              |
| `pnpm format`       | Formats the code                                                       |
| `pnpm mcp:build`    | Builds the [MCP server](mcp/README.md)                                 |

## Where things are

| Path                                   | Holds                                                                        |
| :------------------------------------- | :--------------------------------------------------------------------------- |
| `entrypoints/`                         | Background, search page, settings, popups, content script                    |
| `app/`                                 | Background code that spans features                                          |
| `features/`                            | One folder per feature                                                       |
| `shared/`                              | What only this app shares                                                    |
| `public/experiment/`                   | The code that runs inside the browser: tabs, host overrides, backup, updates |
| `mcp/`                                 | The MCP server for AI agents                                                 |
| `screenshots/`, `scripts/`             | Screenshots, recordings, checks and the release script                       |
| [`packages/deck`](../../packages/deck) | The search both apps share                                                   |

## Screenshots and recordings

They come from a mocked copy of the interface with demo data, never from a real
browser.

```bash
pnpm screenshots                      # docs/screenshots/, and dark/ for the dark theme
pnpm screenshots:dev                  # look at one scene: http://127.0.0.1:4177/screenshots/index.html?scene=search-omnibar
node scripts/record-gif.mjs <name>    # docs/gifs/ (needs ffmpeg)
```

## Pull requests

- Keep each one about one thing, and run `pnpm check` first.
- Mention the issue it belongs to.
- Your work is licensed under the same [MIT license](LICENSE).

## Reporting a bug

[Open an issue](https://github.com/SanderCokart/browser-deck/issues) with your
Zen version, your Zen Deck version, the steps to repeat it, and any errors from
the Browser Console (`Ctrl+Shift+J`).

## Why it is not on addons.mozilla.org

Mozilla does not accept add-ons that use experiment APIs (`experiment_apis` in
the manifest). Zen's spaces and folders cannot be reached without them. GitHub
releases are the only way Zen Deck is published.

## Release

1. Write the notes in `docs/releases/vX.Y.Z.md` with the
   [release-notes skill](../../.cursor/skills/release-notes/SKILL.md). Every
   release uses that format, patches too.
2. Commit everything, and log in with `gh auth login`. The script refuses a dirty
   working tree.
3. Preview, then release:

   ```bash
   pnpm release patch --dry-run --notes-file docs/releases/vX.Y.Z.md
   pnpm release patch --notes-file docs/releases/vX.Y.Z.md
   pnpm release minor --title "Short phrase" --notes-file docs/releases/vX.Y.Z.md
   ```

4. Check that the release has both files: `zen-deck-vX.Y.Z-firefox.zip` and
   `zen-deck-mcp.mjs`.

The script raises the version, commits, tags `vX.Y.Z`, builds both files and
publishes them. `--canary` makes it a prerelease. If it fails, follow the steps
it prints before you try again.
