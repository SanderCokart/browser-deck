---
name: release-notes
description: Write or fix GitHub release notes for Zen Deck or Chrome Deck, for any release (patch, minor or major), in the one house format. Diffs against the previous release, captures screenshots or GIFs, and writes the app's docs/releases/vX.Y.Z.md. Use for release notes, a changelog, or before any `pnpm release`.
---

# Release notes

Both apps use this format, for every release. A patch is shorter, not different.

|                     | Zen Deck                                           | Chrome Deck                                              |
| ------------------- | -------------------------------------------------- | -------------------------------------------------------- |
| App folder (`$APP`) | `apps/zen-deck`                                    | `apps/chrome-deck`                                       |
| Tag (`$TAG`)        | `vX.Y.Z`                                           | `chrome-deck@X.Y.Z`                                      |
| Previous tag        | `git describe --tags --abbrev=0 --match 'v[0-9]*'` | `git describe --tags --abbrev=0 --match 'chrome-deck@*'` |
| Notes file          | `$APP/docs/releases/vX.Y.Z.md`                     | `$APP/docs/releases/vX.Y.Z.md`                           |
| Extension asset     | `zen-deck-vX.Y.Z-firefox.zip`                      | `chrome-deck-X.Y.Z-chrome.zip`                           |
| MCP asset           | `zen-deck-mcp.mjs`                                 | `chrome-deck-mcp.mjs`                                    |
| Models to copy      | patch `v5.4.1.md`, minor `v5.8.0.md`               | patch `v1.0.1.md`, minor `v1.1.0.md`                     |

Read the model for your app and release size before you write. Run commands from `$APP`; run `pnpm install` only at the repository root.

## 1. Gather the changes

```bash
git log --no-merges --pretty='%h %s' $PREV..HEAD -- . ../../packages
git diff --stat $PREV..HEAD -- . ../../packages
git diff $PREV..HEAD -- ../../packages/deck/src/shared/messaging/protocol.ts   # new messages = feature signals
```

- `packages/*` is shared. A change there usually belongs in both apps' notes. Check that the app really shows it.
- For a minor or major, compare with the last release users are on, and include fixes from skipped patches.
- Read the diff, not only commit subjects. Sort into **feature**, **fix**, **cosmetic**, **removed**, **permissions**, **MCP** and **upgrade-affecting** (add-on id, settings migration, shortcut ids, new browser preferences).
- Look for removed settings and storage keys. People lose things silently otherwise.
- Check every claim in the code. Never describe behaviour you did not see.

## 2. Write the file

Sections in this order. Leave out what is empty; never reorder.

| #   | Section                                                       | Patch         | Minor, major |
| --- | ------------------------------------------------------------- | ------------- | ------------ |
| 1   | **Header block** (below)                                      | yes           | yes          |
| 2   | `> [!IMPORTANT]`: something the reader must do after updating | when needed   | when needed  |
| 3   | `## Highlights`: 4 to 7 bullets, then the hero image          | no            | yes          |
| 4   | One `##` section per highlight, in the same order             | no            | yes          |
| 5   | `## Features`: what has no section of its own, collapsed      | when any      | when any     |
| 6   | `## Bug fixes`, collapsed                                     | when any      | when any     |
| 7   | `## Cosmetic changes`, collapsed                              | when any      | when any     |
| 8   | `## Removed`: bullets, each naming what to use instead        | when any      | when any     |
| 9   | `## Permissions`: each new or dropped one, and why            | when any      | when any     |
| 10  | `## For AI agents (MCP)`: tools or protocol changed           | when any      | when any     |
| 11  | `## Install or update`                                        | yes           | yes          |
| 12  | `<sub>Screenshots use demo data.</sub>`                       | with an image | yes          |

### Header block

```html
<p align="center">
  <img
    src="https://raw.githubusercontent.com/SanderCokart/browser-deck/$TAG/$APP/public/icon/128.png"
    alt="Chrome Deck logo"
    width="128"
    height="128"
  />
</p>

<h1 align="center">Chrome Deck X.Y.Z</h1>

<p align="center">
  <strong>Tagline of three to six words.</strong><br />
  One sentence that says what changed.
</p>
```

### Collapsed entries

Features, bug fixes and cosmetic changes:

```html
<details>
  <summary>
    <strong>Lead phrase.</strong> One sentence saying what is different for the user.
  </summary>

  Two or three sentences: when it applies, what it replaces, what stays the same.
</details>
```

- The summary must be enough on its own. Markdown does not work inside `<summary>`; use `<code>` and `<strong>`.
- A fix says what the user saw and what happens now, never "fixed regression".

### Install or update

Two paths, in this order: people on the previous version, then everyone else. End with the matching MCP server. Link the assets under `releases/download/$TAG/`.

- **Zen Deck** updates in place: **Install now** on the update notice. Otherwise the zip through `about:addons` → ⚙ → **Install Add-on From File…**.
- **Chrome Deck** has no update check. Unzip over the same folder, then the reload arrow in `chrome://extensions`. New installs use **Load unpacked** and set their shortcuts.

### Two rules that break the page when ignored

- **One line per paragraph and per bullet.** GitHub's release page turns every line break inside a paragraph into a visible one. A README may be wrapped; release notes may not.
- **Pin every image to the tag**, so later changes never alter old notes: `https://raw.githubusercontent.com/SanderCokart/browser-deck/$TAG/$APP/docs/screenshots/dark/<file>.png`, and `docs/gifs/<file>.gif` for GIFs. Relative paths do not work in a release body. Alt text says what is shown.

## 3. Capture visuals

A minor or major has one visual per highlight. A patch needs none, unless the reader has to find something on screen. Use the mocked harness, never a real browser: no personal data, and anyone can repeat it.

|                      | Zen Deck                                                                     | Chrome Deck                                                  |
| -------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Screenshot           | add to `screenshots/capture.spec.ts`, `pnpm screenshots`                     | the same                                                     |
| GIF, only for motion | add a flow to `scripts/record-gif.mjs`, `node scripts/record-gif.mjs <name>` | add a flow to `scripts/record-videos.mjs`, `pnpm recordings` |

Use the dark screenshots. Keep a GIF under about 2 MB and 3 to 8 seconds. Open a frame and check it: no blank first frame, no action cut off. Do not use `<video>`; release pages drop it.

## 4. Voice

- Plain and concrete, second person. Short sentences, one idea each. Name the real keys, menus and labels.
- Say what it does before why it matters. Say what is _not_ changing when people might worry.
- No hype ("seamless", "powerful"), no emoji, no filler intro. Em dashes only in the release title. Apply the `unslop` skill if you have it.

## 5. Check before you hand it over

- [ ] Sections and order match the table, and the header block is there.
- [ ] No paragraph or bullet is spread over more than one line.
- [ ] Every image file exists in the repository at that path, and every URL uses the right tag.
- [ ] `## Install or update` names the right version and assets.
- [ ] Compared side by side with the model, it looks like the same series.

## 6. Preview and release

These steps push and publish, so do them only when the user asked for a release or a preview.

**Preview.** A file on disk does not show how the page will look. Commit and push the notes and images, then make a draft whose images point at that commit:

```bash
SHA=$(git rev-parse HEAD)
sed "s#/browser-deck/$TAG/#/browser-deck/$SHA/#g" docs/releases/vX.Y.Z.md > "$TMPDIR/preview.md"
gh release create "$TAG-preview" --draft --target "$SHA" --title "<title> (preview)" --notes-file "$TMPDIR/preview.md"
```

Check that every image URL answers 200, then give the user the draft's address. Refresh it with `gh release edit`. Delete it once approved: `gh release delete "$TAG-preview" --yes`.

**Release.** Commit the notes and images first; the script refuses a dirty tree and the image links need them in the tag.

```bash
pnpm check
pnpm release patch --notes-file docs/releases/vX.Y.Z.md
pnpm release minor --title "<short phrase>" --notes-file docs/releases/vX.Y.Z.md
```

- Always pass `--notes-file`. `--generate-notes` and `--message` skip this format.
- The title of an `x.y.0` becomes `<App> X.Y.0 — <short phrase>`. A patch keeps its tag as title.
- Chrome Deck is a prerelease unless you add `--full`. It is never GitHub's **Latest**.
