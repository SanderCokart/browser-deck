# Browser Deck — monorepo guide

Turborepo + pnpm workspaces holding the Deck browser extensions. Each app has
its own `AGENTS.md`; read it before working in that app.

| Path                      | What                                                                                                   | Guide                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------- |
| `apps/zen-deck`           | Zen / Firefox extension (MV2), the full product                                                        | `apps/zen-deck/AGENTS.md`    |
| `apps/chrome-deck`        | Chrome extension (MV3), port in progress                                                               | `apps/chrome-deck/AGENTS.md` |
| `apps/chrome-mcp`         | Standalone Node MCP server for Chrome Deck (port 47653; Zen Deck's MCP stays in `apps/zen-deck/mcp`)   | `apps/chrome-mcp/README.md`  |
| `apps/chrome-host-helper` | Native messaging helper that lets Chrome Deck's host overrides cover HTTPS; ships inside the extension | `apps/chrome-deck/AGENTS.md` |
| `site`                    | Documentation for both apps (VitePress), published to GitHub Pages from `main`                         | this file, Docs site         |
| `packages/*`              | Shared code and tooling (below)                                                                        | this file                    |

## Before you commit

```bash
pnpm check   # at the root: typecheck + lint + test for every workspace
```

Inside one app, `pnpm check` runs just that app. The pre-commit hook (root
`.husky/`) runs lint-staged with each app's own `lint-staged` block.

## Installing

`pnpm install` **only at the root**. There is one `pnpm-lock.yaml`. pnpm does
not hoist: a workspace can import only what its own `package.json` declares,
so a missing dependency fails there even if another workspace has it. Consequences:

- Never hard-code `node_modules/<pkg>/…` in a script or config. Resolve it:
  `dirname(createRequire(import.meta.url).resolve("<pkg>/package.json"))`.
- Add a dependency to the workspace that uses it:
  `pnpm add <pkg> --filter zen-deck` (or `--filter @browser-deck/core`). Workspace
  packages are `"workspace:*"`.
- Keep shared versions in step across apps (Preact, Vitest, WXT, Tailwind).

## Packages

| Package                            | Holds                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@browser-deck/core`               | Browser-agnostic logic with tests: `debug` (WXT_DEBUG logging), `number`, `search/ranking`, `search/web-search` (engines, `searchEngineHome`), `search/reuse-url` (match an already-open tab, unwrap mail links). No `browser.*`, no DOM.                                                                                           |
| `@browser-deck/deck`               | The Deck search UI both apps render (`features/search/ui/SearchApp`) and everything it imports: the message protocol (`shared/messaging/protocol`), display settings, complexity presets, parts of timers/tags/todos/forge/hosts. Paths mirror zen-deck's old ones under `src/`. `styles.css` = ui styles + a scan of this package. |
| `@browser-deck/mcp-bridge`         | The Node side of both MCP servers: the loopback WebSocket the extension dials, and sharing it between servers. A `DeckProduct` names what differs (`apps/chrome-mcp/src/bridge.ts`, `apps/zen-deck/mcp/bridge.ts`).                                                                                                                 |
| `@browser-deck/ui`                 | Zen Deck's design system: `styles.css` tokens, `primitives/`, `hardware/*.css`, `sound/`, `theme`, `cn`. Each module is listed in `exports`.                                                                                                                                                                                        |
| `@browser-deck/tsconfig`           | `base.json` for packages; `wxt-app.json` layered over `.wxt/tsconfig.json`.                                                                                                                                                                                                                                                         |
| `@browser-deck/eslint-config`      | `browserDeckConfig()` and `boundary(files, banned, message)`.                                                                                                                                                                                                                                                                       |
| `@browser-deck/vitest-config`      | `browserDeckVitest(new URL(".", import.meta.url), { include })`.                                                                                                                                                                                                                                                                    |
| `@browser-deck/prettier-config`    | Prettier settings.                                                                                                                                                                                                                                                                                                                  |
| `@browser-deck/screenshot-harness` | `harnessViteConfig`, `harnessPlaywrightConfig`, and `captureScenes` from `/capture`.                                                                                                                                                                                                                                                |

`packages/deck/AGENTS.md` maps the shared search UI; each app's AGENTS.md maps
only that app.

Packages ship source (TypeScript, or JavaScript with `.d.ts`); there is no build
step. App Vite builds compile them.

## Rules

- **Dependencies point down:** apps → packages. A package never imports an app,
  and `core` never imports `ui`.
- **Move code down only when a second app needs it.** Zen Deck's `shared/` and
  `features/*/model` are candidates, but move them one area at a time with tests.
- **Browser-specific code stays in the app.** Zen's experiment APIs and Chrome's
  overlay and pin workarounds are not shared.
- **Tooling config lives in packages.** An app's `eslint.config.js`,
  `vitest.config.*`, `tsconfig.json` and `prettier.config.js` should be a few
  lines on top of the shared package.

## Docs site

`site/` is the user documentation of both apps:
https://sandercokart.github.io/browser-deck/. `pnpm docs:dev` serves it,
`pnpm docs:build` builds it and checks every link and anchor. A push to `main`
publishes it.

- **A feature change updates its page** in `site/chrome-deck/`, `site/zen-deck/` or
  `site/_shared/` (text both apps show).
- **Every feature is listed once**, in `site/.vitepress/features.mjs`, with the first
  preset that has it. The slider on the site reads it, and `pnpm docs:features`
  writes the list in both READMEs. Never edit that list in a README.
- **Pictures and clips are the apps' own** (`apps/*/docs`), shown with
  `<Shot name="…" alt="…" />` and `<Clip name="…" alt="…" />`. A clip needs the MP4
  in `docs/recordings/` and the GIF of the same name.
- **`site/public/privacy/` must keep its address**: the Chrome Web Store links to it.
- **The release pages** (`site/*/releases.md`, not committed) are made from the GitHub
  releases by `site/scripts/releases.mjs`. A published release rebuilds the site.
- The AI agent pages show `apps/chrome-mcp/README.md` and
  `apps/zen-deck/mcp/README.md`.

## Handoff

At the end of every push, update `.agents/handoff.md`: a short recap of where
the work stands, what was just pushed, what is next, and the things a new agent
must know before touching it (gotchas, decisions, unverified bits). Replace
stale entries rather than appending a log; git history is the log.

Porting Zen Deck into Chrome Deck: `.agents/chrome-deck-transfer.md`. After
each transferred feature, check that item off and point handoff **Next** at
the next unchecked box.

Chrome Deck **direction** (2026-12-11): Deck owns the tab list and behaves
like Zen; the side panel is the tab list and a Chrome tab exists only while a
Deck tab is loaded. Plan: `.agents/deck-state-plan.md`. It replaces
`.agents/trim.md`. `.agents/custom-plan.md` stays abandoned (its UI commits
are reused, not its model).

## Releases

**Release notes have one format, for both apps and every release, patches
included.** Follow the `release-notes` skill
(`.cursor/skills/release-notes/SKILL.md`; `.claude/skills/` points to it) and
release with `--notes-file`, never `--generate-notes`.

Each app releases from this repository with its own tag prefix, so they
never collide: Zen Deck `vX.Y.Z` (`apps/zen-deck/scripts/release.mjs`,
assets `zen-deck-<tag>-firefox.zip` + `zen-deck-mcp.mjs`), Chrome Deck
`chrome-deck@X.Y.Z` (`apps/chrome-deck/scripts/release.mjs`, asset
`chrome-deck-<version>-chrome.zip`). Zen Deck's in-extension updater scans
the releases list and only trusts plain-semver tags carrying a
`-firefox.zip` asset under either repo name (browser-deck, or the
pre-rename Zen-Deck its older releases live under), so Chrome Deck releases
never hide Zen Deck updates.

Each app has its own newest release, found by its tag prefix. The READMEs
link Zen Deck to `releases/latest` and Chrome Deck to
`releases?q=tag%3Achrome-deck%401`: GitHub's plain release search also
matches release notes (Zen Deck 5.7.0's mention Chrome Deck), and `tag:`
only prefix-matches from the version on, so bump that `1` at Chrome Deck
2.0. GitHub's repo-wide **Latest**
badge stays on Zen Deck: installs on Zen Deck 5.6.0 or older read
`releases/latest` for updates, and every Zen Deck version documents
`releases/latest/download/zen-deck-mcp.mjs`. So a Chrome Deck release is
published with `--latest=false`, prerelease (the script's default) or
`--full`; it is still the newest Chrome Deck. By hand:
`gh release edit <tag> --draft=false --latest=false`.

**Planned: Zen Deck moves to Changesets-style tags (`zen-deck@X.Y.Z`).**
Chrome Deck uses them from 1.0.0. Zen Deck keeps `vX.Y.Z` for now: the
updaters in 5.6.0, 5.6.1 and 5.7.0 accept only tags matching
`^v?\d+\.\d+\.\d+$` and read the version from the tag, so a
`zen-deck@` tag is invisible to them. The migration, like the rename shim:

1. A `vX.Y.Z` release whose updater (`features/updates/model/release.ts`,
   `parseVersion`) also accepts `zen-deck@X.Y.Z`, with tests.
2. The next release onward is tagged `zen-deck@X.Y.Z`. Older installs take
   two hops: to the last `v` release, then on. The Zen Deck release script
   finds the previous tag in both styles (`--match`), and the docs' `q=v5`
   release filters change.
3. Accepted cost: installs on 5.6.0 (which read `releases/latest`) stop
   seeing updates once Latest carries a `zen-deck@` tag; they install by
   hand, as after the rename.

**The repo was renamed `Zen-Deck` → `browser-deck`** on 2026-12-16, after
Zen Deck 5.6.1 and 5.7.0 shipped. GitHub redirects the old name, so never
create a repository called `Zen-Deck` again: that would break every
redirect, including the old-name media URLs in published release notes.
Keep `LEGACY_RELEASES_REPO` and the legacy download prefix in the updater
and `zenUpdate`: 5.6.1+ installs and older notes rely on them. Installs on
5.6.0 or older only accept the old name and update by hand.

To try an unreleased build, run `pnpm build` in the app and load its
`.output/` folder (Chrome Deck: `apps/chrome-deck/.output/chrome-mv3`, Load
unpacked). Build output is never committed; only a release gets a zip.
