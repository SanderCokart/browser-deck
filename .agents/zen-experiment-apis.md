# Zen Deck's experiment APIs and the Firefox store

Research, 2026-12-24, on `feature/monorepo` at `73e74c5` (Zen Deck 5.7.0), with
Zen 1.28b. Nothing in the extension was changed.

## Answer

- **One thing blocks the store: the `experiment_apis` key** in
  `apps/zen-deck/wxt.config.ts`. It covers four APIs, all ours: `zenTabs`,
  `zenHosts`, `zenBackup` and `zenUpdate`. How much of them is used does not
  matter; declaring one is enough.
- Mozilla cannot sign such an extension on addons.mozilla.org
  ([Firefox source docs][basics]). That goes for a listed add-on and for a
  signed one we host ourselves: `web-ext lint` gives the same error,
  `MANIFEST_FIELD_PRIVILEGED`, with and without `--self-hosted`.
- With the key and the scripts taken out, the same build lints with **0
  errors**. That is the automatic check only, not a review.
- `zenBackup`, `zenUpdate` and `zenHosts` can go or be replaced. **`zenTabs` is
  what makes this a Zen extension**: of its 35 functions, 3 have a full public
  equivalent, 14 a partial one and 18 none.
- So a store version would be a second, smaller product, not this one with a
  flag switched off. See [What a store version could be](#what-a-store-version-could-be).

## The four APIs

| API         | What it does                                                                                                 | Without it                                                     | Way out                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `zenTabs`   | Spaces, folders, essentials, labels, the Alt+F overlay                                                       | Most of Zen Deck                                               | Partial, listed below                                                                                |
| `zenHosts`  | Host overrides: a local proxy per IP, on raw sockets (`nsIServerSocket`), with a log file in the temp folder | Host overrides are off                                         | A native helper, as Chrome Deck has in `apps/chrome-host-helper`. `proxy.onRequest` itself is public |
| `zenBackup` | Settings in a file in the profile, so they survive an uninstall                                              | Already optional: `settings-backup.ts` does nothing without it | `storage.sync`, or export and import                                                                 |
| `zenUpdate` | Installs a GitHub release over the running add-on (`AddonManager`)                                           | Falls back to opening the zip                                  | Drop it: the store updates add-ons itself                                                            |

## `zenTabs`, function by function

"Public?" is whether a normal extension API can do it. Lines are in
`apps/zen-deck/public/experiment/zenTabs/api.js`; nearly every caller goes
through `apps/zen-deck/features/zen/adapter.ts`.

### Reading tabs, spaces and folders

Everything the search lists comes from here.

| Function          | Line | Reaches into                                                                                                      | Public? | Instead                                                                                                      |
| ----------------- | ---- | ----------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `getAllTabs`      | 1601 | `gZenWorkspaces.allStoredTabs`, `zen-workspace-id`, `zen-essential`, `zenStaticLabel`, `SessionStore.getTabState` | Partly  | `tabs.query` (the fallback in `adapter.ts` `listTabs`): only the current space, no essential flag, no labels |
| `getSelectedTabs` | 1624 | `gBrowser.selectedTabs`, `multiselected`                                                                          | Yes     | `tabs.query({highlighted: true})`, already the fallback                                                      |
| `getSpaces`       | 1570 | `gZenWorkspaces.getWorkspaces()`                                                                                  | **No**  | None                                                                                                         |
| `listFolders`     | 1882 | `zen-folder` elements in the window                                                                               | Partly  | `tabGroups.query`: name and collapsed state, current space only                                              |
| `getCustomLabels` | 1534 | `tab.zenStaticLabel`                                                                                              | **No**  | None; `tab.title` is the page's own title                                                                    |
| `getPinnedUrl`    | 2298 | `tab._zenPinnedInitialState`                                                                                      | **No**  | None                                                                                                         |
| `getDebugInfo`    | 1458 | All of the above                                                                                                  | Yes     | Not needed without the experiment                                                                            |

### Going to a tab or space

| Function             | Line | Reaches into                                          | Public? | Instead                                                                     |
| -------------------- | ---- | ----------------------------------------------------- | ------- | --------------------------------------------------------------------------- |
| `activateTab`        | 1816 | `gZenWorkspaces.switchTabIfNeeded`                    | Yes     | `tabs.update({active: true})` switches space too, given an ID               |
| `activateTabByDomId` | 1869 | The same, by DOM ID, for tabs without an extension ID | **No**  | None                                                                        |
| `switchSpace`        | 1647 | `gZenWorkspaces.changeWorkspaceWithID`                | **No**  | None directly; activating a known tab in that space does it                 |
| `selectEmptyTab`     | 1833 | `.tabbrowser-tab[zen-empty-tab]`                      | Partly  | Unloading the tab on screen picks another tab instead, already the fallback |

### Changing tabs

| Function                      | Line | Reaches into                                     | Public? | Instead                                                                         |
| ----------------------------- | ---- | ------------------------------------------------ | ------- | ------------------------------------------------------------------------------- |
| `setPinned`                   | 2265 | `gBrowser.pinTab`, then repairs Zen's pinned URL | Partly  | `tabs.update({pinned})`; a tab pinned while loading may keep a blank pinned URL |
| `setPinnedUrl`                | 2308 | `gZenWindowSync.setPinnedUrl`                    | **No**  | None                                                                            |
| `replacePinnedUrlWithCurrent` | 2327 | `gZenWindowSync.setPinnedTabState`               | **No**  | None                                                                            |
| `setEssential`                | 2225 | `gZenPinnedTabManager.addToEssentials`           | **No**  | None                                                                            |
| `clearEssential`              | 2246 | `gZenPinnedTabManager.removeEssentials`          | **No**  | None                                                                            |
| `moveTab`                     | 2041 | `gBrowser.moveTabBefore` / `moveTabAfter`        | Partly  | `tabs.move`, by index and within what `tabs.query` lists                        |
| `setLabel`                    | 1774 | `tab.zenStaticLabel`, `gBrowser._setTabLabel`    | **No**  | None; a content script can only change the page's own title                     |
| `changeLabel`                 | 1661 | `gZenTabRenamer.start`, `#tab-label-input`       | **No**  | None; Deck would need its own rename dialog                                     |

### Folders and spaces

Used by the search's commands, by organizing issue tabs and by the MCP tools.

| Function               | Line | Reaches into                                       | Public? | Instead                                                                     |
| ---------------------- | ---- | -------------------------------------------------- | ------- | --------------------------------------------------------------------------- |
| `createFolder`         | 1899 | `gZenFolders.createFolder`                         | Partly  | `tabs.group` makes a group; whether Zen treats it as a folder is unverified |
| `renameFolder`         | 1952 | `folder.label`                                     | Partly  | `tabGroups.update({title})`, unverified on a Zen folder                     |
| `moveTabsToFolder`     | 1965 | `folder.addTabs`, `gBrowser.pinTab`                | Partly  | `tabs.group({groupId})`, unverified on a Zen folder                         |
| `removeTabsFromFolder` | 2008 | `gBrowser.ungroupTab`                              | Partly  | `tabs.ungroup`, unverified on a Zen folder                                  |
| `moveFolder`           | 2112 | `gZenFolders.changeFolderToSpace`, moves DOM nodes | Partly  | `tabGroups.move` inside one space at most; no nesting, no other space       |
| `deleteFolder`         | 2173 | `folder.delete()`                                  | **No**  | None for an empty folder                                                    |
| `moveTabsToSpace`      | 2025 | `gZenWorkspaces.moveTabsToWorkspace`               | **No**  | None                                                                        |
| `createSpace`          | 2070 | `gZenWorkspaces.createAndSaveWorkspace`            | **No**  | None                                                                        |
| `renameSpace`          | 2093 | `gZenWorkspaces.saveWorkspace`                     | **No**  | None                                                                        |
| `deleteSpace`          | 2197 | `gZenWorkspaces.removeWorkspace`                   | **No**  | None                                                                        |

### Drawing over the browser window

Adds an extension `<browser>` to Zen's own window (`createXULElement`, `ExtensionParent`).

| Function                | Line | Reaches into                                           | Public? | Instead                                                                                            |
| ----------------------- | ---- | ------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------------------- |
| `preloadOmnibarOverlay` | 1500 | A hidden overlay in the window                         | Partly  | The in-page overlay of `entrypoints/zen-deck.content`, already the fallback: normal web pages only |
| `toggleOmnibarOverlay`  | 1462 | Same                                                   | Partly  | Same                                                                                               |
| `showOmnibarOverlay`    | 1490 | Same                                                   | Partly  | Same                                                                                               |
| `hideOmnibarOverlay`    | 1526 | Same                                                   | Partly  | Same                                                                                               |
| `enableEmptyTabHome`    | 1509 | An overlay over Zen's empty tab, `ZenWorkspaceChanged` | **No**  | None. A New Tab page (`chrome_url_overrides`) is the nearest thing                                 |

### Links from other programs

| Function             | Line | Reaches into                                     | Public? | Instead                                                   |
| -------------------- | ---- | ------------------------------------------------ | ------- | --------------------------------------------------------- |
| `consumeExternalTab` | 1436 | Replaces `gBrowser.addTab` to see `fromExternal` | **No**  | None; `tabs.onCreated` does not say where a tab came from |

## What a plain extension sees in Zen

Measured with a throwaway add-on without experiments, in an empty Zen profile
with two spaces, an essential, a folder and a renamed tab:

- `tabs.query({})` left out the unpinned tab in the other space. It was not
  marked as hidden; it was simply missing. It appeared once that space was active.
- `tabs.get` and `tabs.update({active: true})` did work on that missing tab, by
  an ID remembered from `tabs.onUpdated`, and Zen switched to its space.
- An essential looks like any pinned tab.
- The folder showed up in `tabGroups.query` with its name.
- The renamed tab had its page title. The label was nowhere.
- `tabs.group` on a loose tab returned a group. Pinning that tab afterwards took
  it out again.

So an extension could remember tabs of other spaces as it meets them. It would
start out blind to them, and could not name or list the spaces.

## Other store rules that would come up

Not experiments, but a review looks at them. From the [Add-on Policies][policies]:

| What we have                                                      | Rule                                                                                                   | To do                                                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| The MCP bridge sends tabs, titles and addresses to a local server | Data handled outside the add-on or browser counts as transmission, and browsing activity needs consent | The manifest now declares `none`. Declare it, and ask first. The bridge is already off until it has a token |
| `strict_min_version` 128                                          | Firefox's built-in consent counts only when the add-on needs 140 or later                              | Raise it to 140, or build our own consent page                                                              |
| `zenUpdate`                                                       | Add-ons must be self-contained and not load remote code                                                | Goes with the experiment. My reading: the rule does not name self-updating                                  |
| `<all_urls>`, `proxy`, `tabs`, `sessions`                         | Only permissions the add-on needs                                                                      | Explain each one; make `proxy` optional if host overrides stay                                              |
| Minified build                                                    | Reviewers need the source and build steps                                                              | `pnpm zip:sources` exists; it was not checked with this monorepo's workspace packages                       |
| Three `innerHTML` warnings in the lint                            | Warnings, not errors                                                                                   | Be ready to explain them                                                                                    |

## What a store version could be

1. **Stay as it is.** Zen users keep setting two preferences and installing a zip.
   Nothing is lost.
2. **A "Deck for Firefox" next to it**, built from `packages/deck` with only public
   APIs: the search as an in-page overlay, the current window's tabs, issues,
   requests, todos, timers, tags, and the sidebar from `examples/zen-sidebar`. No
   spaces, essentials or labels. In plain Firefox those do not exist anyway.
   Most of it has fallbacks in `adapter.ts` already.
3. **Deck owns the tabs**, as Chrome Deck does. The most work, and in Zen it would
   compete with Zen's own spaces.

A fourth route is outside our hands: Zen offering spaces and folders as a normal
extension API. Then most of the "No" rows disappear.

## Not checked

- Zen Deck itself was not run without its experiments, only built and linted.
- Nothing was submitted to Mozilla. A reviewer can object to more than this.
- Group functions (`tabs.group`, `tabGroups.update`) on existing Zen folders.

## Checking this again

```bash
cd apps/zen-deck && pnpm build
pnpm exec web-ext lint --source-dir=.output/firefox-mv2
```

The function list is `public/experiment/zenTabs/schema.json`.

[basics]: https://firefox-source-docs.mozilla.org/toolkit/components/extensions/webextensions/basics.html
[policies]: https://extensionworkshop.com/documentation/publish/add-on-policies/
