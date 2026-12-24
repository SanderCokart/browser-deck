# Chrome Web Store listing

The text to paste into the developer dashboard for each submission. The
manifest's `name` and `description` come from `wxt.config.ts`. Change them
there; the dashboard cannot edit them after upload.

Why the store name differs from the code name: Google's
[branding guidelines](https://developer.chrome.com/docs/webstore/branding)
forbid a Google trademark as an extension's name without written permission,
so the listing says **TabDeck for Google Chrome™**. The code, repository,
`chrome-deck@` tags and release assets stay Chrome Deck.

## Package

- Upload `chrome-deck-<version>-chrome.zip` from the GitHub release (or
  `pnpm zip` in `apps/chrome-deck`). `manifest.json` sits at the zip's root.
- Each upload needs a higher `version` than the last one in the store.
- Needs Chrome 130 or newer (`minimum_chrome_version`).

## Store listing tab

**Name** (from the manifest): TabDeck for Google Chrome™

**Summary** (from the manifest, 132 characters max):
Zen-style tab manager: spaces, pinned tabs, folders and a fast tab search, kept in a side panel.

**Category:** Productivity → Workflow & Planning

**Language:** English

**Description:**

```text
TabDeck brings the Zen browser's way of handling tabs to Google Chrome™.

Your tabs live in a side panel (Alt+S) and a full-window tab search (Alt+F):

• Spaces: separate sets of tabs for work, personal and projects. Switch with Alt+Shift+←/→.
• Pinned tabs that stay: close a pin and it unloads instead of disappearing.
• Folders, custom tab names (Alt+R) and colour themes.
• Search every open and unloaded tab by title, address, tag or status, then jump to it.
• Tab timers (Alt+T), todos and reminders on any tab.
• Unloaded tabs keep their place and their icon, and reload when you open them.
• An optional local MCP bridge lets AI tools such as Claude or Cursor organise your tabs. It is off by default and connects only to your own computer.

Private by design: no account, no analytics, no tracking. Everything stays in your browser.

After installing, open chrome://extensions/shortcuts to set the keys Chrome does not assign itself (Alt+F, Ctrl+W, Alt+R, Alt+T). TabDeck shows a reminder until they are set.

Source code and support: https://github.com/SanderCokart/browser-deck

Google Chrome is a trademark of Google LLC. TabDeck is not made or endorsed by Google.
```

**Graphics:**

- Store icon: `.output/chrome-mv3/icon/128.png` (128×128).
- Screenshots (1280×800): `store/screenshots/*.png`, in file-name order.
  Recapture with `pnpm store:screenshots`.
- Small promo tile (440×280): optional, none yet.

**Homepage URL:** https://sandercokart.github.io/browser-deck/

**Support URL:** https://github.com/SanderCokart/browser-deck/issues

## Privacy tab

**Single purpose:**

```text
TabDeck is a tab manager: it organises the user's tabs into spaces, pinned tabs and folders, and lets them find and switch tabs from a side panel, a tab search and the New Tab page.
```

**Permission justifications:**

| Permission                            | Justification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`                                | Lists, opens, moves, closes and unloads the user's tabs, and reads their titles and addresses to show and search them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `storage`                             | Keeps the user's spaces, pins, folders, tab names, todos, timers and settings on their computer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `favicon`                             | Shows a site's icon for tabs that are unloaded, from Chrome's own icon cache.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `contextMenus`                        | Adds "Open TabDeck side panel" to the right-click menu of pages and the toolbar icon.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `activeTab`                           | Opens the tab search over the page the user is on when they press the shortcut.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `scripting`                           | Injects the tab-search overlay into the current page when the user presses Alt+F, reads a GitHub or GitLab page's branch name to name that tab, and lists the hostnames a page contacted while the user has the host override editor open.                                                                                                                                                                                                                                                                                                                                                                                        |
| `clipboardWrite`                      | Copies a tab's link when the user chooses "Copy link".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `tabGroups`                           | Puts tabs into a Chrome tab group when the user asks for it with the `>group` command.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `alarms`                              | Fires the tab timers and todo reminders the user sets.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `notifications`                       | Tells the user that a tab timer or reminder they set has finished.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `offscreen`                           | Plays the tab search's open and close sound, and holds the optional local MCP connection (127.0.0.1) while the user has it turned on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `proxy`                               | Host overrides, off by default: sends only the hostnames the user lists to the IP address they chose, for testing a site on a staging server. Set only while the user has a route on.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `bookmarks`                           | Saves a tab, or the tabs the user picked, in a bookmarks folder they name, when they choose "Bookmark tab". TabDeck looks through the bookmarks bar only to find that folder.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `webNavigation`                       | "Reuse tab": tells whether a new tab was opened by a link from another app or on a page, so the user is taken to the tab that already shows that page instead of a duplicate. Nothing about the navigation is kept.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `declarativeNetRequestWithHostAccess` | Host overrides of a single tab, off by default: adds a random token to that tab's requests to the hostnames the user listed, so the user's own helper program knows which tab they are from and can pick its server. The helper removes the token. Also blocks those requests in that tab while the helper cannot route them. Session rules only; no other request is touched.                                                                                                                                                                                                                                                    |
| `nativeMessaging` (optional)          | Asked for only when the user sets up host overrides for HTTPS. Talks to a helper program they install on their own computer, without admin rights, which opens the connection to the IP address they chose. Chrome runs it only while a route is on, or to add or remove a certificate. For routes of all tabs it does not decrypt anything. For a route of a single tab it decrypts HTTPS to the listed hostnames on the user's computer, after the user read what that means and trusted a certificate for them in TabDeck and in Windows. Nothing of that traffic is saved, logged or sent anywhere but the site's own server. |
| `sidePanel`                           | Shows the user's tab list in Chrome's side panel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Host `<all_urls>`                     | Shows the tab search over any page the user is on; keeps a screenshot of a tab when it is unloaded, so the page shows until it reloads (Chrome's captureVisibleTab requires `<all_urls>`); reads the target branch of a GitHub or GitLab page the user opened.                                                                                                                                                                                                                                                                                                                                                                    |

**Remote code:** No, I am not using remote code. (All scripts ship in the
package; the bundle has no `eval` or `new Function`.)

**Data usage:** TabDeck processes web browsing activity (tab addresses and
titles) and website content (screenshots of unloaded tabs) on the user's
computer only. If the user routes a single tab, the helper program on their
computer also passes that site's decrypted traffic through, which can hold
passwords and login cookies; it keeps none of it. Nothing is sent to the
developer. Tick to be safe:

- [x] Web history
- [x] Website content
- [x] Authentication information

Then certify all three statements (no selling, no unrelated use, no
creditworthiness use).

**Privacy policy URL:** https://sandercokart.github.io/browser-deck/privacy/
(source: `site/privacy/index.html` at the repo root, deployed by
`.github/workflows/pages.yml`).

## Distribution tab

Free, all regions, public.

## Test instructions tab

No login needed. Note for the reviewer:

```text
No account or setup needed. Press Alt+S, or right-click the toolbar icon and choose "Open TabDeck side panel", to open the side panel. Clicking the toolbar icon opens the settings; the New Tab page shows the tab search. Alt+F opens the search over a web page once the shortcut is set at chrome://extensions/shortcuts.
```
