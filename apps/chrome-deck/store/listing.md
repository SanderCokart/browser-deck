# Chrome Web Store listing

The text to paste into the developer dashboard for each submission. The
manifest's `name` and `description` come from `wxt.config.ts`. Change them
there; the dashboard cannot edit them after upload.

Why the store name differs from the code name: Google's
[branding guidelines](https://developer.chrome.com/docs/webstore/branding)
forbid a Google trademark as an extension's name without written permission,
so the listing says **TabDeck for Google Chrome™**. The code, repository,
`chrome-deck@` tags and release assets stay Chrome Deck.

## The first submission: 1.1.0

Nothing was ever published: the dashboard has a draft with 1.0.1. So 1.1.0 is the first
version in the store, and there is nobody to update yet.

1. `main` must have 1.1.0, so the privacy page describes it. Done on 2027-01-01.
2. **Package:** open the draft and upload the new zip (below) in place of 1.0.1.
3. **Store listing:** paste the description again and replace all five screenshots. Check
   the icon, the promo tile, the category and both URLs.
4. **Privacy:** compare every field with the tables below. New since 1.0.1: `proxy`,
   `bookmarks`, `webNavigation`, `declarativeNetRequestWithHostAccess` and
   `nativeMessaging`. Changed: `storage`, `scripting`, `offscreen` and the host permission.
   Gone: `tabGroups`. Read the data usage part again.
5. **Distribution** and **Test instructions:** as below.
6. Submit without publishing automatically, so the page goes live on release day.

## Package

- Upload `chrome-deck-<version>-chrome-store.zip` (`pnpm zip:store` in
  `apps/chrome-deck`), not the zip of the GitHub release: that one has the manifest
  `key`, which the store can refuse. `manifest.json` sits at the zip's root.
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

• Spaces: separate sets of tabs for work, personal and projects, each with its own icon, colour and texture. Switch with Alt+Shift+←/→.
• Pinned tabs that stay: close a pin and it unloads instead of disappearing. After a restart it is back on the page you pinned.
• Folders inside folders, custom tab names (Alt+R), and drag and drop as in Zen.
• Split view: drop a tab on another one to see both side by side (Chrome 155 or newer).
• Search the tabs of every space, open or unloaded, by title, address, tag or status, then jump to one or act on all of them.
• GitHub and GitLab issues, pull requests and merge requests in a list of their own.
• Tab timers (Alt+T), todos and reminders on any tab.
• Pick several tabs to close, move, duplicate or bookmark them, or to copy all their links.
• Unloaded tabs keep their place and their icon, and reload when you open them.
• As simple as you want: one slider decides how much there is, a short setup lets you try every look and sound, and a tutorial shows you what you turned on.
• For developers: host overrides send the hostnames you choose to another server, for one tab or all of them. Off by default; HTTPS needs a small helper program that you install yourself.
• Export everything to a file and import it in another browser or account, or sync your settings with your Google account.
• An optional local MCP bridge lets AI tools such as Claude or Cursor organise your tabs. It is off by default and connects only to your own computer.

Private by design: no account, no analytics, no tracking. Your tabs and settings are kept in your browser. Syncing your settings with your own Google account is optional and off by default.

After installing, open chrome://extensions/shortcuts to set the keys Chrome did not assign itself. TabDeck shows a reminder until they are set.

Source code and support: https://github.com/SanderCokart/browser-deck

Google Chrome is a trademark of Google LLC. TabDeck is not made or endorsed by Google.
```

**Graphics:**

- Store icon: `.output/chrome-mv3/icon/128.png` (128×128).
- Screenshots (1280×800): `store/screenshots/*.png`, in file-name order. Replace all
  five with every version.
  Recapture with `pnpm store:screenshots`.
- Small promo tile (440×280): `store/promo-small.png`.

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
| `storage`                             | Keeps the user's spaces, pins, folders, tab names, todos, timers and settings on their computer. If the user turns it on, syncs display settings, quick actions and tag names with their own Google account through `storage.sync`.                                                                                                                                                                                                                                                                                                                                                                                               |
| `favicon`                             | Shows a site's icon for tabs that are unloaded, from Chrome's own icon cache.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `contextMenus`                        | Adds "Open TabDeck side panel" to the right-click menu of pages and the toolbar icon.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `activeTab`                           | Opens the tab search over the page the user is on when they press the shortcut.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `scripting`                           | Shows the tab search over the current page when the user presses Alt+F, asks for a new tab name when they press Alt+R, reads the title, description, labels and target branch of a GitHub or GitLab issue or request page to name and group that tab, and lists the hostnames a page contacted while the user has the host override editor open. All injected code ships in the package.                                                                                                                                                                                                                                          |
| `clipboardWrite`                      | Copies a tab's link when the user chooses "Copy link".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `alarms`                              | Fires the tab timers and todo reminders the user sets.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `notifications`                       | Tells the user that a tab timer or reminder they set has finished.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `offscreen`                           | Plays the tab search's open and close sound, and holds the optional local MCP connection (127.0.0.1) while the user has it turned on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `proxy`                               | Host overrides, off by default: sends only the hostnames the user lists to the IP address they chose, for testing a site on a staging server. Set only while the user has a route on.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `bookmarks`                           | Saves a tab, or the tabs the user picked, in a bookmarks folder they name, when they choose "Bookmark tab". TabDeck looks through the bookmarks bar only to find that folder.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `webNavigation`                       | "Reuse tab": tells whether a new tab was opened by a link from another app or on a page, so the user is taken to the tab that already shows that page instead of a duplicate. Nothing about the navigation is kept.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `declarativeNetRequestWithHostAccess` | Host overrides of a single tab, off by default: adds a random token to that tab's requests to the hostnames the user listed, so the user's own helper program knows which tab they are from and can pick its server. The helper removes the token. Also blocks those requests in that tab while the helper cannot route them. Session rules only; no other request is touched.                                                                                                                                                                                                                                                    |
| `nativeMessaging` (optional)          | Asked for only when the user sets up host overrides for HTTPS. Talks to a helper program they install on their own computer, without admin rights, which opens the connection to the IP address they chose. Chrome runs it only while a route is on, or to add or remove a certificate. For routes of all tabs it does not decrypt anything. For a route of a single tab it decrypts HTTPS to the listed hostnames on the user's computer, after the user read what that means and trusted a certificate for them in TabDeck and in Windows. Nothing of that traffic is saved, logged or sent anywhere but the site's own server. |
| `sidePanel`                           | Shows the user's tab list in Chrome's side panel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Host `<all_urls>`                     | TabDeck manages tabs on any site, so it needs access to any page the user has open: to show the tab search over that page; to keep a screenshot of a tab when it is unloaded, shown until the page reloads (Chrome's captureVisibleTab needs `<all_urls>`), kept in session storage only; to read the title, description, labels and target branch of GitHub or GitLab issue and request pages, which can be on any self-hosted address; and for the host overrides the user makes, which can be for any hostname. Page content is never sent to the developer.                                                                   |

**Remote code:** No, I am not using remote code. (All scripts ship in the
package; the bundle has no `eval` or `new Function`.)

**Data usage:** TabDeck processes web browsing activity (tab addresses and
titles) and website content (screenshots of unloaded tabs) on the user's
computer only. If the user turns on sync, display settings, quick actions and
tag names go to their own Google account through Chrome's sync; no tabs or page
content. If the user routes a single tab, the helper program on their
computer also passes that site's decrypted traffic through, which can hold
passwords and login cookies; it keeps none of it. Nothing is sent to the
developer. Tick to be safe:

- [x] Web history
- [x] Website content
- [x] Authentication information

Then certify all three statements (no selling, no unrelated use, no
creditworthiness use).

**Privacy policy URL:** https://sandercokart.github.io/browser-deck/privacy/
(source: `site/public/privacy/index.html` at the repo root, deployed by
`.github/workflows/pages.yml`).

## Distribution tab

Free, all regions, public.

## Test instructions tab

No login needed. Note for the reviewer:

```text
No account or setup needed. Press Alt+S, or right-click the toolbar icon and choose "Open TabDeck side panel", to open the side panel. Clicking the toolbar icon opens the settings; the New Tab page shows the tab search. Alt+F opens the search over a web page once the shortcut is set at chrome://extensions/shortcuts.
```
