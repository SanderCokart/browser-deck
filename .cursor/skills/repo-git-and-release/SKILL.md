---
name: repo-git-and-release
description: Always apply. Enforces LF line endings, Windows format:check diagnosis, merge into main, GitHub release flags, and branch cleanup anti-patterns for this browser extension repo.
---

> **Monorepo:** Zen Deck is `apps/zen-deck` and Chrome Deck is `apps/chrome-deck`. Run app commands from that app's folder; run `pnpm install` only at the repository root.

# Git, format, and release

## Line endings

This repo is LF-only: `.gitattributes` (`* text=auto eol=lf`), Prettier `endOfLine: "lf"`, `.editorconfig`, and `.vscode/settings.json` (`files.eol: \n`). Do not set `git config` (`core.autocrlf`). Do not switch Prettier to `endOfLine: "auto"`.

If `format:check` fails on many files, inspect bytes on one small file. Do not `pnpm format` the whole tree, `git add --renormalize`, or `git ls-files | xargs rm`.

## Release notes

Every release of either app, patches included, has a notes file in the house format: follow the `release-notes` skill, then `pnpm release <bump> --notes-file docs/releases/vX.Y.Z.md` from the app's folder. Do not use `--generate-notes` or `--message` for a published release, and do not create a throwaway `RELEASE.md`.

Do not invent flags. Read the usage in that app's `scripts/release.mjs`. Minor and major (`x.y.0`) require `--title "…"`; the GitHub title becomes `Zen Deck x.y.0 — …` or `Chrome Deck x.y.0 — …`. Patches keep their tag as title. Zen Deck: pass `--canary` for a prerelease, which leaves Latest unchanged. Chrome Deck: a prerelease by default, `--full` for a full release, never Latest.

## Merge and branch cleanup

If the user asked to merge into main or delete remote branches, run that on the first attempt and request smart-mode approval immediately. Do not weaken the command.

Cleanup: `git branch --merged main` then `git branch -d` and matching `git push origin --delete`. List `--no-merged` before `-D`.
