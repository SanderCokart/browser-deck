<p align="center">
  <img src="icon.png" alt="Chrome Deck logo" width="128" height="128" />
</p>

<h1 align="center">Chrome Deck</h1>

<p align="center">
  <strong>Zen's tab deck, rebuilt for Chrome.</strong>
</p>

<p align="center">
  <a href="https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true">Download</a>
  ·
  <a href="#installation-and-setup">Install</a>
  ·
  <a href="#features">Features</a>
  ·
  <a href="#ai-agents-mcp">AI agents (MCP)</a>
  ·
  <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>
</p>

Deck owns your tabs. Search them all with `Alt+F`, live in them from the
side panel with `Alt+S`, and pin pages the way Zen pins tabs: close one and
it unloads instead of disappearing. Chrome's own tab features are not good
enough to keep, so Chrome Deck asks you to leave them behind: its side
panel and full-window search replace them (see
[Make Deck your tab list](#make-deck-your-tab-list)).

Chrome Deck is the Chrome (MV3) twin of [Zen Deck](../zen-deck/README.md);
together they make up [Browser Deck](../../README.md). The search UI,
timers, todos, tags and settings are shared with Zen Deck. What differs is
the tab model underneath, rebuilt around what Chrome actually lets an
extension do (see [How it works in Chrome](#how-it-works-in-chrome)).

The borrowing runs both ways. Chrome Deck took Zen Deck's deck wholesale:
search, sidebar behaviour, commands, the hardware look. The port gave ideas
back to the shared deck: `>` commands planned against tab rows so unloaded
tabs stay reachable, the active-tab picking model, and the navigator's
section model. Its MCP server follows the design of Zen Deck's, adapted to
Deck tab ids and an offscreen socket. A few behaviours stay Chrome Deck-only
where Zen's native spaces already answer differently: by-issue grouping,
**Pin unpinned** and **Open all**. The side panel's list went back as well:
Zen Deck's search is laid out like it since 5.8.0.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/chrome-search.png">
    <img src="docs/screenshots/chrome-search.png" alt="Chrome Deck's Alt+F search over a page in Chrome, with essentials, tabs, the space bar and the issue navigator" width="100%" />
  </picture>
</p>

## Contents

- [Installation and setup](#installation-and-setup)
  - [Make Deck your tab list](#make-deck-your-tab-list)
- [Features](#features)

<details>
<summary>All features</summary>

- [Search](#search)
- [Commands](#commands)
- [Filters](#filters)
- [Side panel](#side-panel)
- [Pins and pinned URLs](#pins-and-pinned-urls)
- [Essential tabs](#essential-tabs)
- [Spaces](#spaces)
- [Folders](#folders)
- [Issues and requests](#issues-and-requests)
- [Todos](#todos)
- [Todos without a tab](#todos-without-a-tab)
- [Timers](#timers)
- [Status colours](#status-colours)
- [Tags](#tags)
- [Quick actions](#quick-actions)
- [Renaming](#renaming)
- [The tab menu](#the-tab-menu)
- [Web search](#web-search)
- [New Tab page](#new-tab-page)
- [Toolbar popup fallback](#toolbar-popup-fallback)
- [Settings](#settings)
- [Layout and theme](#layout-and-theme)
- [Gaps](#gaps)
- [Sound](#sound)
- [Reuse an open tab](#reuse-an-open-tab)
- [Host overrides](#host-overrides)
- [AI agents (MCP)](#ai-agents-mcp)

</details>

- [Keyboard shortcuts](#keyboard-shortcuts)
- [How it works in Chrome](#how-it-works-in-chrome)
- [Known limits](#known-limits)
- [Development](#development)
- [Project structure](#project-structure)
- [Credits and license](#credits-and-license)

## Installation and setup

Chrome Deck is not in the Chrome Web Store yet: it has not been through
review, so for now you install the release zip unpacked. A Web Store listing
is planned.

1. **Load the extension.** Download `chrome-deck-X.Y.Z-chrome.zip` from the
   latest [Chrome Deck release](https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true)
   and unzip it somewhere it can stay; Chrome loads the extension from that
   folder every time it starts. Open `chrome://extensions`, turn on
   **Developer mode**, choose **Load unpacked**, and pick the unzipped folder.
   Chrome does not load a `.zip` directly. (Building it yourself? Pick
   `apps/chrome-deck/.output/chrome-mv3` after `pnpm build`; see
   [Development](#development).)

   To update, unzip the new release over the same folder and click the
   reload arrow on Chrome Deck's card in `chrome://extensions`. Your Deck
   state stays in the browser profile, so tabs and settings are kept.

2. **Bind the shortcuts Chrome will not set for you.** Open
   `chrome://extensions/shortcuts`:

   | Command (as Chrome lists it)               | Bind to       | What it does                                                 |
   | :----------------------------------------- | :------------ | :----------------------------------------------------------- |
   | Open the tab search (Alt+F)                | `Alt+F`       | Opens the Deck search over the current page                  |
   | Open or close the side panel (Alt+S)       | `Alt+S`       | Toggles the side panel tab list                              |
   | Close the tab, or unload a pin (Ctrl+W)    | `Ctrl+W`      | Closes tabs the Deck way: a pin unloads, a normal tab closes |
   | Switch to the next space (Alt+Shift+→)     | `Alt+Shift+→` | Moves to the next Deck space                                 |
   | Switch to the previous space (Alt+Shift+←) | `Alt+Shift+←` | Moves to the previous Deck space                             |
   | Rename the current tab (Alt+R)             | `Alt+R`       | Names the tab in Deck                                        |
   | Set a timer on the current tab (Alt+T)     | `Alt+T`       | Opens the timer window                                       |

   Each command names its key, so the page tells you what to type. Chrome
   suggests `Alt+S` and the space keys itself, refuses `Alt+F` on Windows
   (it is Chrome's own menu key) and `Ctrl+W` outright, and takes only four
   suggested keys, so `Alt+R` and `Alt+T` are manual too. Until every key is
   bound, the search shows a **Shortcuts not set** bar naming the missing
   ones, with a button straight to the shortcuts page. Coming from Chrome
   Deck 1.0.0: the commands were renamed to fix their order, and Chrome
   keeps keys by command, so every shortcut is blank after the update,
   suggested ones included. Set them all once more.

3. **Pin the toolbar icon** (optional, recommended): clicking it opens
   Settings. On `chrome://` pages and the Web Store, where the overlay cannot
   be injected, `Alt+F` opens the search under this icon.

4. **Leave Chrome's tabs behind.** See
   [Make Deck your tab list](#make-deck-your-tab-list) below.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/shortcut-notice.png">
    <img src="docs/screenshots/shortcut-notice.png" alt="The search with the Shortcuts not set notice bar naming the keys Chrome left unbound" width="860" />
  </picture>
</p>

### Make Deck your tab list

Chrome Deck is meant to replace Chrome's tab features, not sit beside
them. Once it is installed, stop managing tabs in Chrome's own tab strip:
Deck's side panel (`Alt+S`) is your tab list, and the full-window search
(`Alt+F`, or any New Tab) is where you find, open, sort and close tabs.
Chrome's strip only shows the tabs Deck has loaded right now, so treat it
as a status line, not a workspace.

Set Chrome up so Deck is the only tab list you look at:

- **Use horizontal tabs.** If you switched Chrome to vertical tabs,
  right-click that tab sidebar and choose **Show tabs at the top** (the
  label varies by Chrome version), or at least collapse it to icons. A
  second vertical tab list next to Deck's only duplicates it, without
  spaces, essentials or pins that remember their page.
- **Keep Deck's side panel open** with `Alt+S` as your sidebar, and close
  it with `Alt+S` when you want the full width; `Alt+F` still reaches
  everything.
- **Close tabs through Deck.** Bind `Ctrl+W` (step 2 above), so a pin
  unloads instead of disappearing.
- **Organise with Deck,** with its spaces, folders, pins and essentials,
  rather than Chrome's tab groups.

## Features

Deck's tab list is its own, not Chrome's tab strip:

- **A Chrome tab exists only while a Deck tab is loaded.** Unloaded pins and
  essentials stay in the list, dimmed, keeping their page, icon, name,
  timers, todos and status — and cost no memory.
- **The side panel (`Alt+S`) is the tab list**, arranged like Zen's sidebar:
  essentials on top, then pinned folders and pins, a divider, then normal
  tabs and folders, with a space bar along the bottom.
- **The search (`Alt+F`) covers the whole page area** and searches every
  space at once: titles, URLs and Deck names, with GitHub/GitLab issues and
  requests in their own navigator and todos in a third column.
- **The New Tab page is the search.** Picking a tab from it closes it, as in
  Zen; it only lingers when it is the only thing in the window.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/chrome-sidebar.png">
    <img src="docs/screenshots/chrome-sidebar.png" alt="Chrome with Deck's side panel open: essentials, pinned folders, the divider with Clear, normal tabs and the space bar" width="100%" />
  </picture>
</p>

### Search

`Alt+F` opens the search over the current page with a hardware motion and
voice. The current tab has an accent ring wherever it appears, essentials
included, and the strip under the search field carries its timer, todo and
status controls — click the strip to close the search; that tab is already on
screen.

<p align="center">
  <img src="docs/gifs/overlay-open.gif" alt="Alt+F opening the search over a page" width="100%" />
</p>

- **The tab list is the side panel's**: essentials as tiles, the space's name,
  its pins, a divider, the normal tabs, and the spaces as icons at the foot.
  Drag to pin, reorder, file into folders or make an essential, by the same
  rules. A space with [its own theme](#spaces) colours the search too. While you type it lists the results instead, and searching finds
  tabs in every space.
- **Issues and requests** from GitHub and GitLab open in a navigator beside
  the tabs (see [Issues and requests](#issues-and-requests)).
- **Todos** sit as tinted blocks with a **Done** button and a **Clear…**
  menu, including todos that have no tab.
- **Timers dock** at the bottom: the soonest timer as a large readout, the
  next ones listed under it. The clock button beside the search field, with
  a badge, lists every running timer.
- **Status bar** along the bottom counts tabs, essentials and spaces, plus
  issue, todo and timer counts once there are any, and shows the running
  version.
- **Keyboard:** `Up`/`Down` move one result, `Left`/`Right` jump several,
  `Enter` activates, `Escape` closes, `Tab` moves between the tab list and
  the issue navigator. `Ctrl`/`Shift`-click picks tabs for bulk actions
  without closing the search.
- **Prefixes:** `#` lists issues, `!` lists merge and pull requests, and `@`
  jumps to todos. Type as usual to filter (see [Filters](#filters)); `>` runs
  a [command](#commands), and `Shift+Enter` searches the web or adds a todo
  (see [Web search](#web-search)).

Typing filters tabs, issues and todos together, across every space:

<p align="center">
  <img src="docs/gifs/search-typing.gif" alt="Typing filters tabs, issues and todos together" width="100%" />
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/search-query.png"><img src="docs/screenshots/search-query.png" alt="Filtering the search to GitLab" width="100%" /></picture>
</p>

The **Simple** preset drops the grids, issue navigator and todo column for a
Spotlight-shaped search; **Enhanced** adds timers and row actions; **Pro**
adds the todo column and status colours; **Dev** adds the navigator, tags
and labels. The complexity slider in Settings picks the preset, and every
flag can be toggled individually (see [Settings](#settings)).

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/concept-simple.png"><img src="docs/screenshots/concept-simple.png" alt="The Simple preset: one column, no grids" width="100%" /></picture>
</p>

### Commands

Type `>` at the start of the query to run a command on the highlighted row.
`Shift+Enter` runs it; `Enter` still opens the tab. Add `*` to target every
tab still in the list: `>close * search`. A comma adds another word to
match: `>close * gitlab, docs`. While you type, the pane renames itself to
**To close**, **To delete**, **To group · dest** or **To move · dest**,
listing exactly what the command will touch — Deck tabs included whether
they are loaded or not. Open, close, delete, group and space leave
essential tabs alone.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/command-close-all.png">
    <img src="docs/screenshots/command-close-all.png" alt="The pane renamed To close, listing every tab the command will touch" width="100%" />
  </picture>
</p>

| Command             | What it does                                                                                                                                 |
| :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------- |
| `>close`            | Unload the tab. It stays in the list; its pinned page is remembered                                                                          |
| `>delete`           | Remove the tab entirely (a pin goes too)                                                                                                     |
| `>todo` / `>done`   | Mark the tab as a todo, or clear that todo                                                                                                   |
| `>timer`            | Set a timer: `>timer 20m`, `>timer every 25 minutes`                                                                                         |
| `>alarm`            | A timer with no tab: `>alarm stretch in 20m`                                                                                                 |
| `>open`             | Switch to the tab                                                                                                                            |
| `>group`            | Put the tabs in a Deck folder: `>group Google -- Work` keeps Google and names the folder Work. The folder takes the section its tabs live in |
| `>space`            | Move the tabs to a Deck space, by name — `>space -- Trips` creates the space if needed and leaves this window where it was                   |
| `>reload`           | Reload the tab (loads it first if it is unloaded)                                                                                            |
| `>fold` / `>unfold` | Collapse or expand every folder                                                                                                              |
| `>clear-todos`      | Clear every todo, including ones with no tab                                                                                                 |
| `>dedupe`           | Delete extra copies of the same page, keeping one                                                                                            |

<p align="center">
  <img src="docs/gifs/command-close.gif" alt="Typing >close * search and running it" width="100%" />
</p>

<p align="center">
  <img src="docs/gifs/command-menu.gif" alt="The > command list under the search field" width="100%" />
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/command-menu.png"><img src="docs/screenshots/command-menu.png" alt="The command menu under the search field" width="100%" /></picture>
</p>

### Filters

These terms narrow tabs and, where the navigator is on, issues too. They
complete from a dropdown, stack with plain words, and a comma adds another
word to match:

| Term      | Example            | Keeps                                                                    |
| :-------- | :----------------- | :----------------------------------------------------------------------- |
| `status:` | `status:green`     | Tabs with that status colour (`none` for no light)                       |
| `is:`     | `is:todo`          | `essential`, `pinned`, `todo` or `timer` tabs; repeat it to require more |
| `space:`  | `space:Work`       | Tabs in that space                                                       |
| `in:`     | `in:Product`       | Tabs in that folder                                                      |
| `timer:`  | `timer:on`         | `on` has a timer, `off` does not                                         |
| `tag:`    | `tag:Bug,"my tag"` | Rows with every named tag                                                |
| `ref:`    | `ref:#123`         | An issue and its requests (right-click a row's number to write it)       |
| `-`       | `-draft`           | Hides titles containing that word                                        |

<p align="center">
  <img src="docs/gifs/query-operator.gif" alt="Completing the status: filter" width="100%" />
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/query-operator-status.png"><img src="docs/screenshots/query-operator-status.png" alt="`status:green` keeping only the green tab" width="100%" /></picture>
</p>

<p align="center">
  <img src="docs/gifs/query-exclude.gif" alt="Hiding titles that contain a word with -" width="100%" />
</p>

### Side panel

`Alt+S` toggles Chrome's side panel, which holds Deck's tab list and nothing
else — search, issues and timers are `Alt+F`'s. Essentials come first as
tiles, then the space's pinned folders and loose pins, a divider, the
**New Tab** row, normal folders and tabs, and the space bar at the bottom.
Unloaded tabs are dimmed but fully listed, timers still counting on them.

<p align="center">
  <img src="docs/gifs/sidebar-pick.gif" alt="Picking tabs in the side panel" width="100%" />
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sidebar.png"><img src="docs/screenshots/sidebar.png" alt="The side panel on its own: essentials, pins, folders, divider and space bar" width="100%" /></picture>
</p>

Organising is by dragging, Zen-style:

<p align="center">
  <img src="docs/gifs/sidebar-drag.gif" alt="Dragging a tab above the divider, then into a folder" width="100%" />
</p>

- **Across the divider** pins or unpins. An accent line between two rows
  shows where the tab lands. Drop it on the space's name to make it the
  first pin. The divider is there while the space has unpinned tabs; its
  right end carries **Clear**, which removes them all (pins, folders' pins
  and essentials stay) after asking.
- **Onto a folder** files tabs there; **onto a folder header** from another
  folder moves the folder. Folders themselves drag between sections.
- **To the essentials area** (hover the top of the list) makes a tab an
  essential; drag a tile back out to demote it.
- **Onto a space icon**: hold a tab there for half a second and you go to
  that space with the tab in hand; let go on the icon to move it there as it
  is. Folders cross the same way, tabs included.

Picking works like the search list, and separately per space — switching
space shows that space's pick and keeps the other one's unseen:

- `Ctrl`-click toggles a tab without opening it (the tab on screen is always
  picked), `Shift`-click ranges from the last clicked tab and opens the
  clicked one, a plain click opens and re-anchors.
- Right-clicking a picked tab keeps the pick and acts on all of it: pin,
  unload, close, reload, bookmark (asks for a folder name in the bookmarks
  bar), move to a folder, or file straight into a new one. A pin's **Close**
  removes it outright; **Unload** keeps the row.
- Keyboard: arrows move a cursor row, `Enter` opens it, `Ctrl+A` selects
  every visible row, `Delete`/`Backspace` closes normals and removes pins,
  `Escape` clears the pick.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sidebar-picked.png">
    <img src="docs/screenshots/sidebar-picked.png" alt="Two sidebar tabs picked with Ctrl-click, one of them an unloaded pin still showing its timer" width="420" />
  </picture>
</p>

Each row, folder head, space icon and empty stretch of panel has its own
right-click menu (see [The tab menu](#the-tab-menu)). The background menu
(right-click dead space) closes the sidebar, creates tabs and folders on
whichever side of the divider you clicked, reloads, bookmarks or copies the
links of the pick, selects all, and **Reopens** the last tab closed for good — Deck keeps its
own stack, unloaded tabs included, where Chrome's session restore never
knew them.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sidebar-background-menu.png">
    <img src="docs/screenshots/sidebar-background-menu.png" alt="The sidebar background menu: Close sidebar, New tab, New folder, Reload and Bookmark selected, Select all, Reopen closed tab" width="420" />
  </picture>
</p>

### Pins and pinned URLs

A pin is a Deck tab parked above the divider, and it **remembers its page**.
Pinning stores the address the tab is on (with its title and icon). Closing
it the Deck way — `Ctrl+W`, the row's unload button, middle-click, or
**Unload** in a menu — navigates it back to that page first, then unloads
it: the Chrome tab goes away, the Deck row stays (dimmed, keeping its
timers, todos and status), and opening it again loads the pinned page even
if the tab had wandered off to somewhere else. **Close** in a menu is the
outright version: it deletes the pin.

Each pin's menu carries the two page actions, loaded or not:

- **Edit pinned URL** opens a dialog with the stored address. Enter a web
  address and save; anything else is refused.
- **Replace pinned URL with current** stores the address the tab is showing
  now, with its title and icon.

Chrome's own pinned tabs are imported as Deck pins when Deck first sees
them, so a profile migration is just: install, bind `Ctrl+W`, done.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/pinned-url.png">
    <img src="docs/screenshots/pinned-url.png" alt="Editing a pin's remembered page" width="720" />
  </picture>
</p>

### Essential tabs

Essentials are Deck tabs that sit above every space, as a tile grid at the
top of the search and of the side panel — up to twelve, four columns.
Drag a tab onto the tiles, in the panel or in the search, or use the tab menu's **Add to
essentials**. With no essentials yet, drag it to the very top of the list
and a slot opens. Drag a tile back across the divider or remove it from the
menu to make it a pin of the current space again.

Unloaded essentials and essentials live in another window are dimmed in
place; their menu can still reload or unload them by Deck ID, and search
finds them by page title, by URL, and by their Deck name. Commands skip
essentials: open, close, delete, group and space never touch a tile.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/search-omnibar.png"><img src="docs/screenshots/search-omnibar.png" alt="The essentials grid above the tab list" width="100%" /></picture>
</p>

### Spaces

Spaces are Deck's own workspaces: each window shows one space, essentials
are shared by all of them, and everything else — pins, folders, normal
tabs — belongs to exactly one. Switching a window's space swaps its whole
tab list without closing anything; unloaded tabs simply stay listed. Deck
remembers the tab on screen in each space (an essential counts for the
space it was opened in): switch away and back and you land on it again,
not on the space's most recent tab.

The space bar along the bottom of the panel has one icon per space, or a dot
until you pick one. Click to switch, or step with `Alt+Shift+→`/`←`. The `+`
after the last one adds a space, with a name and an icon. The search has the same bar under its tab
list, with the same menu, also to drop tabs on.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/space-add.png">
    <img src="docs/screenshots/space-add.png" alt="The + after the last space, with the dialog that names the new one" width="720" />
  </picture>
</p>

Right-click a space for:

- **Change icon…**: search all 2,212 of [Lucide](https://lucide.dev)'s line
  icons, take any emoji, or add a PNG, JPG, WebP or SVG of your own.
- **Change theme…**: give the space its own colour (see below).
- **Rename…**
- **Delete space**: closes its tabs and folders. Not offered for the last
  space.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sidebar-space-menu.png">
    <img src="docs/screenshots/sidebar-space-menu.png" alt="Right-clicking a space icon: Change icon, Change theme, Rename, Delete space" width="420" />
  </picture>
</p>

<p align="center">
  <img src="docs/gifs/icon-picker.gif" alt="Searching the icon picker and choosing an icon for a space" width="100%" />
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/space-icon-picker.png">
    <img src="docs/screenshots/space-icon-picker.png" alt="The icon picker, searched for book, with tabs for icons, emoji and your own" width="420" />
  </picture>
</p>

**Themes.** A space's own theme colours the frame and panels of the side panel
and the search, so you see at a glance where you are. Pick a colour on the
wheel, set its brightness, and add grain, grit, dots or lines in the strength
and size you like. The text turns light or dark to match. The real panel shows
every change while the dialog is open; nothing is kept until you press
**Save**, and **Use default** goes back to your normal theme.

<p align="center">
  <img src="docs/gifs/space-theme.gif" alt="Choosing a colour and a texture for a space" width="100%" />
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/space-theme.png">
    <img src="docs/screenshots/space-theme.png" alt="The side panel in a space with its own colour and grain" width="100%" />
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/space-theme-search.png">
    <img src="docs/screenshots/space-theme-search.png" alt="The search in the same space" width="100%" />
  </picture>
</p>

<p align="center">
  <img src="docs/gifs/space-switch.gif" alt="Switching between spaces that each have their own theme" width="100%" />
</p>

Tabs and folders move between spaces by dragging them onto a space icon —
hold there half a second to go to that space with the tab in hand, let go
on the icon to move it there as it is — or with `>space` in the search.
Picking, too, is kept per space: switching away and back restores the pick
you left.

### Folders

Deck folders are one level deep, and each belongs to a section: above the
divider a folder's tabs are pins; below it they are normal tabs. Filing a
tab into a folder makes it that section's kind, wherever it came from —
which is also how `>group` decides the new folder's section, from its tabs.

Click a folder's header to fold it; the folder folds shut, keeping its
current tab visible where it lives, so you always see where you are. In the
search, each pane's **Collapse all** button folds or opens the whole column
at once and turns into **Expand all**; in the panel a shut folder shows its
tab count. While a query is typed, every match shows, folded or not.
`>fold`/`>unfold` do the whole list from the keyboard.

<table>
  <tr>
    <th width="50%">Collapse all, with the current tab still showing</th>
    <th width="50%">Move to folder</th>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/collapse-all.png">
        <img src="docs/screenshots/collapse-all.png" alt="Tabs collapsed, with the current tab still showing in its folder" width="100%" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/tab-move-to-folder.png">
        <img src="docs/screenshots/tab-move-to-folder.png" alt="Move to folder menu listing the space's folders" width="100%" />
      </picture>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/gifs/folder-collapse.gif" alt="Collapse all folding every folder, then Expand all" width="100%" />
</p>

A tab's menu **Move to folder** lists the space's folders and highlights
the one the tab is in; **Remove from folder** takes it back out into its
section, and **New folder…** files it (or the whole pick) straight into a
fresh folder. A folder's own right-click menu renames it, moves it across
the divider, selects everything in it, unloads it all, or deletes it all
— tabs included, after asking. Folders drag like tabs: onto rows, onto
other folders, across the divider, and onto space icons.

### Issues and requests

GitHub and GitLab issue, merge-request and pull-request tabs are detected
from their URLs and gathered in the navigator beside the tabs, grouped by
project, each request showing the branch it merges into — read from the
page, or remembered from the last visit. Labels shown on the page appear on
the row. Prefixes scope the search: `#` lists issues, `!` lists requests,
`@` jumps to todos; `ref:` keeps an issue with its requests, and the
navigator header sorts by number or recency and filters by kind.

On load, ticket tabs also get Deck names — `ISSUE: #123 - …`, `MR: !88 - …`,
`PR: #45 - …` — so the sidebar reads the same way. A name you typed yourself
is never overwritten or cleared by them, and a name leaves with the tab when
it navigates away from a ticket page.

The navigator itself groups by issue: unmatched issues first, then
unmatched pull and merge requests, then a collapsible section per issue
holding it and the requests that belong to it. There is nothing to file or
convert — the shape you see is the shape, in the panel and in the search
alike. The fork button in the header switches to the by-branch tree (Zen's
grouping: project → Issues / target branch) and back; the choice is
remembered.

**Open all** opens every issue and request tab in the space where it
stands — whatever the kind filter, query or todo marks say — so unloaded
ones load and their labels and target branches refresh from their pages.
Beside it, **Pin unpinned** is badged with how many listed issues and
requests are not pinned yet, and pins them all at once (they stay
unloaded until opened). Unpinned issue and request rows carry a small
pin-off mark so they stand out; pinned rows carry nothing. The buttons,
the marks and the by-issue grouping are Deck-only — Zen's navigator has
neither.

<p align="center">
  <img src="docs/gifs/open-all-issues.gif" alt="Open all loading every issue and request tab" width="100%" />
</p>

<p align="center">
  <img src="docs/gifs/grouping-toggle.gif" alt="Switching the navigator from by-issue to by-branch grouping" width="100%" />
</p>

<p align="center">
  <img src="docs/gifs/issue-sort.gif" alt="Sorting the navigator by number and recency" width="100%" />
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/issues-grouped.png"><img src="docs/screenshots/issues-grouped.png" alt="The navigator grouped by issue, with the pin and open-all buttons" width="100%" /></picture>
</p>

### Todos

Mark a tab with its row key, the tab menu or `>todo`, and it joins the todo
column, tinted by its status colour. The column has a **Done** button per
row (drag to reorder) and a **Clear…** menu for the whole column — marking
done, or clearing and closing. `>done` and `>clear-todos` do the same from
the keyboard. With **Leave Tabs** on (Settings), a todo tab leaves the tab
list and lives only in Todos, except while a `>` command is typed, so
`>close *` can still reach it.

<p align="center">
  <img src="docs/gifs/todo-reorder.gif" alt="Dragging a todo to reorder it" width="100%" />
</p>

### Todos without a tab

Besides marking a tab as todo, type `@` then a sentence in the search field
and press `Shift+Enter`: `@call Sam in 20m`. The time in the sentence
becomes its timer, repetitions included (`@stretch every 30m`). These
todos sit under the tab todos in the todo column. Drag to reorder, `Enter`
to rename. They survive restarts and their timers fire even when no Deck
page is open. An `@` query filters their titles like tab todos.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/custom-todo-compose.png">
    <img src="docs/screenshots/custom-todo-compose.png" alt="Composing a tabless todo with @ in the search field" width="100%" />
  </picture>
</p>

<p align="center">
  <img src="docs/gifs/custom-todo.gif" alt="Adding a tabless todo with a timer from one sentence" width="100%" />
</p>

### Timers

`Alt+T` sets a timer on the current tab. The clock on a row and **Timer**
in the tab menu open the same controls, and running timers count down on
the row (in the panel too, unloaded tabs included). A timer can repeat:
`every 25 minutes` or `every weekday at 9am`, with a circling-arrow icon
beside the countdown. The timers dock sits at the bottom of the search,
and the ⏱ button beside the search field — badged with the running count —
lists every timer for jumping to, editing or clearing.

<p align="center">
  <img src="docs/gifs/timers-list.gif" alt="Opening the active timers list" width="100%" />
</p>

Besides the presets, the **When** field reads plain language: `45m`,
`1d 30m`, `tomorrow at 9am`, `friday at 5pm`, or a repeating schedule.
**Ends at** fills in as you type, so you can check the result before
pressing **Set**, or pick the date and time there directly.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/timer-natural-language.png"><img src="docs/screenshots/timer-natural-language.png" alt="Typing “friday at 5pm” fills in the end time" width="100%" /></picture>
</p>

<p align="center">
  <img src="docs/gifs/timer-form.gif" alt="Typing a plain-language time into the timer form" width="100%" />
</p>

|                                                                                                   Active timers                                                                                                   |                                                                                                   The timer form in the search                                                                                                    |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/timers-from-search.png"><img src="docs/screenshots/timers-from-search.png" alt="Active timers list" width="100%" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/timer-form.png"><img src="docs/screenshots/timer-form.png" alt="Timer form with presets and a plain-language field" width="100%" /></picture> |

Timers work on tabs that are not loaded anywhere, and timers with no tab
at all (`>alarm stretch in 20m`, or a timed `@` todo) sit in the same dock.
They survive restarts; when one finishes you get a notification, and
clicking it opens its tab — by Deck ID, so an unloaded pin opens at its
pinned page. On pages where the overlay cannot run, `Alt+T` opens the same
form in its own popup window:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/timer-popup.png">
    <img src="docs/screenshots/timer-popup.png" alt="The timer form in its own popup window" width="560" />
  </picture>
</p>

### Status colours

The status is a traffic light you set per tab: red, orange and green dots,
plus a forbidden sign for no status. Set it from the row key or the status
row in the tab menu — the menu stays open, so a colour and a todo can be
set at once. It tints the tab's row in every column, search and panel
alike. The colours are blank canvas: what they mean is entirely up to you.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/tab-status.png">
    <img src="docs/screenshots/tab-status.png" alt="The traffic-light status menu: Red, Orange, Green" width="360" />
  </picture>
</p>

### Tags

Name tags and pick their colours in Settings. Issue, request and todo rows
show their tags as chips under the title. The tag key — the fifth row key —
adds or removes one; right-click a row for quick tags (your starred tags,
or every tag when none are starred, plus a field that finds a tag or
creates it). Right-click a chip to add its name to the query with `tag:`.
Tags are in the **Dev** preset, the one that has the issue navigator.

<p align="center">
  <img src="docs/gifs/tag-query.gif" alt="Filtering by tag from a chip" width="100%" />
</p>

|                                                                                               Tag chips on a row                                                                                               |                                                                                          `tag:Bug` in the search                                                                                           |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/issue-tags.png"><img src="docs/screenshots/issue-tags.png" alt="An issue row with its tag chips" width="100%" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/query-tag.png"><img src="docs/screenshots/query-tag.png" alt="Filtering to the tagged issue" width="100%" /></picture> |

### Quick actions

Settings → **Quick actions** decides which keys sit on a tab row: the
built-in To-do, Copy link, Timer, Status and Tags keys (Reload starts off).
Hover or select a row and they appear at its right edge, stepping aside
for the timer and status readouts. Add your own keys too — a fixed-length
timer, a tag toggle or a status colour, each with an icon, a name and a
tooltip you choose, or a key that opens the timer form, duplicates the tab
or closes it. The icon comes from the same picker as the spaces' icons: line
icons, emoji or your own images. Custom keys are stored with your settings.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/quick-actions.png"><img src="docs/screenshots/quick-actions.png" alt="A row's quick actions on hover" width="100%" /></picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/quick-action-icons.png">
    <img src="docs/screenshots/quick-action-icons.png" alt="Quick action settings, with custom keys that each have their own icon" width="720" />
  </picture>
</p>

### Renaming

`Alt+R`, or **Rename** in the tab menu, names the tab in Deck. Chrome
offers no way to rename its tab strip, so the name lives in Deck's list,
panel and search — and matches search too, so the nickname you give a page
is how you find it again. A named pin shows its name while it sits on its
pinned page (or unloaded); browsed elsewhere it shows the page's live
title, with the name on hover. Forge auto-names (`ISSUE:`/`MR:`/`PR:`)
never overwrite or clear a name you typed.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/rename-tab.png">
    <img src="docs/screenshots/rename-tab.png" alt="The rename dialog" width="520" />
  </picture>
</p>

### The tab menu

Right-click any row — in the search, the issue navigator or the side
panel — and one menu gathers everything about the tab:

- **Close tab**, **Unload**, **Pin/Unpin**, **Reload**, **Duplicate** and
  **Copy link**
- **Rename**, **Mark as todo**, **Timer** (or Remove timer), the status
  traffic light, and tags on issue/todo rows
- **Bookmark** the tab (or the whole pick), **Move to folder** / **Remove
  from folder** / **New folder…** for the pick
- For pins and essentials: **Add to essentials** / remove, **Edit pinned
  URL** and **Replace pinned URL with current**

Right-clicking a picked row keeps the pick: the menu then acts on every
picked tab at once (bulk Pin/Unpin, Close, Reload, Duplicate, Copy links,
Bookmark, Move). **Copy links** puts one address per line on the clipboard.

<p align="center">
  <img src="docs/gifs/copy-links.gif" alt="Picking several tabs and copying their links" width="100%" />
</p>

**Duplicate** puts the copy next to its original, in the same folder; an
essential's copy is a normal tab. One tab opens its copy, several copy in
the background. The copy keeps the tab's name and its own host overrides,
not its Back history, timer, todo, tags or status.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sidebar-tab-menu.png">
    <img src="docs/screenshots/sidebar-tab-menu.png" alt="The tab menu in the side panel" width="420" />
  </picture>
</p>

<p align="center">
  <img src="docs/gifs/tab-menu.gif" alt="Opening the tab menu" width="100%" />
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/tab-context-menu.png"><img src="docs/screenshots/tab-context-menu.png" alt="The tab menu in the search" width="100%" /></picture>
</p>

### Web search

The engine sits at the left end of the search field. Click it to pick
Google, DuckDuckGo, Bing, Brave, Kagi, Startpage or Ecosia; the choice is
remembered. `Shift+Enter` takes whatever is in the field to the web, in a
new tab — except on an `@` query (that adds a todo) or a `>` command:

- **A site** opens directly: `github.com/zen-browser`, `localhost:3000`, an
  IP address.
- **Anything else** is searched with your engine. Start the query with `?`
  to search for something that happens to look like a site.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/web-search.png">
    <img src="docs/screenshots/web-search.png" alt="The search engine menu at the left of the search field" width="720" />
  </picture>
</p>

### New Tab page

Deck's New Tab page **is** the search, mounted full-window and staying open
while you work. Picking a tab from it closes that New Tab (you asked for a
page, not a search page); `Ctrl+T` opens a fresh one, and there is only
ever one Deck New Tab per window — leaving it any other way closes it too.
`Alt+F` does nothing there: the search is already on screen, and the
toolbar popup must not cover it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/chrome-newtab.png">
    <img src="docs/screenshots/chrome-newtab.png" alt="Deck's New Tab page: the full search in a Chrome window" width="100%" />
  </picture>
</p>

### Toolbar popup fallback

Where Chrome blocks extension pages from being injected — `chrome://`
pages, the Web Store, the stock New Tab page when Deck's override is not in
play — the same search opens as the toolbar popup, anchored to the pinned
toolbar icon. Chrome caps action popups at 800×600, so it is the compact
form of the search (tabs only, no issue columns). Only `Alt+F` opens it:
clicking the toolbar button opens [Settings](#settings). Incognito gets the popup as well, once the
extension is allowed in incognito windows.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/search-popup.png"><img src="docs/screenshots/search-popup.png" alt="The toolbar popup fallback" width="100%" /></picture>
</p>

### Settings

Every option in this guide lives in Settings. Open it by clicking the
toolbar button or the gear at the right of the search field, or in `chrome://extensions` → Chrome Deck → **Options**. Changes apply as you
make them, with no save button.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/settings-gear.png"><img src="docs/screenshots/settings-gear.png" alt="The gear beside the search field opens Settings" width="100%" /></picture>
</p>

<p align="center">
  <img src="docs/gifs/settings-scroll.gif" alt="Scrolling through Settings" width="100%" />
</p>

<details>
<summary>The full settings page</summary>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/display-settings.png"><img src="docs/screenshots/display-settings.png" alt="Settings page" width="100%" /></picture>
</p>

</details>

- **Complexity** is a Simple → Enhanced → Pro → Dev slider with a switch per
  feature under it: spaces and essentials grids, timers, folder grouping,
  status colours, tags, the issue navigator, GitHub/GitLab labels,
  fullscreen overlay, todo column, and reuse of open tabs. Moving the
  slider overwrites the switches; ticking one off the preset reads Custom.
- **Quick actions** (see above) lives here too.
- **Data** wipes the extension's storage when you want a clean slate.
  Uninstalling does not clear it, so onboarding would not run again.

The Dev preset also turns on [host overrides](#host-overrides) and the
**AI agents (MCP)** module, which pairs this browser with Chrome Deck's MCP
server (see [AI agents (MCP)](#ai-agents-mcp)).

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/complexity-settings.png"><img src="docs/screenshots/complexity-settings.png" alt="The complexity module: preset slider and a switch per feature" width="100%" /></picture>
</p>

### Layout and theme

The **Theme** module picks **System**, **Light** or **Dark**; System
follows Chrome's colour scheme. Accent, frame, panels and text start on
**AUTO**, which takes each colour from the theme, so light and dark keep a
fitting palette until you pick your own; each custom colour has a reset
back to AUTO, and applies in both themes at once.

**Background opacity** is a slider from 0% to 100% and starts at 80%: it
fades the panels so the page behind the search shows through, while text,
keys and timers stay solid. The **Transition** controls pick the overlay's
open motion and duration. **Font size** and **Density** reshape the search
around the same tokens — on the search itself, `Ctrl` + mouse wheel changes
the font size a pixel per notch, and the overlay keeps its size whatever
the page zoom. The interface uses IBM Plex Mono and Inter, bundled with
the extension, so it looks the same on every machine.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/theme-colors.png">
    <img src="docs/screenshots/theme-colors.png" alt="Accent, frame, panels and text colour keys on AUTO" width="720" />
  </picture>
</p>

|                                                                                                             Colour keys                                                                                                             |                                                                                                     Colours on the search                                                                                                      |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/custom-colors-settings.png"><img src="docs/screenshots/custom-colors-settings.png" alt="Settings with a kiln palette" width="100%" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/display-colors.png"><img src="docs/screenshots/display-colors.png" alt="The search tinted by the custom palette" width="100%" /></picture> |

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/spacing-size-and-zoom.png"><img src="docs/screenshots/spacing-size-and-zoom.png" alt="A larger font size and density" width="100%" /></picture>
</p>

### Gaps

The **Gaps** module has a slider for each kind of neighbour: tabs, folders,
sections, issues and requests, and todos (grids have none here — Deck's
spaces and essentials keep the overlay's own spacing). The **Padding to
gap ratio** dial decides how each amount is spent: at 1 it is split
evenly, turn it down and the space becomes gap between elements, turn it
up and it becomes padding inside them.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/gap-settings.png">
    <img src="docs/screenshots/gap-settings.png" alt="The Gaps module with a slider per neighbour and the ratio dial" width="720" />
  </picture>
</p>

### Sound

**Interface sounds** are on by default. Key clicks, latches and chimes
play while you search, rename a tab, edit a pinned URL, set todos and set
timers — and the overlay plays a whoosh on open and close. The **Volume**
dial sets the level, and the **Click**, **Tick** and **Chime** buttons play
each voice so you can hear it before you use it. Chrome suspends audio in
the overlay frame, so the background plays those voices through an
offscreen document.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/sound-settings.png">
    <img src="docs/screenshots/sound-settings.png" alt="Sound module with the volume dial, the interface sounds switch and test buttons" width="560" />
  </picture>
</p>

The sounds come from the hardware kit in
[SPEC-01](https://github.com/shuding/spec-01) — see
[Credits and license](#credits-and-license).

### Reuse an open tab

When another app opens a link in Chrome (a mail client, Slack, a terminal),
or a page link opens a new tab, Chrome normally opens a new tab every time.
Turn on **Reuse tab** in the **Chrome Deck** module in Settings, and Deck
focuses the tab that already has that address instead — across spaces, so
the same page does not pile up in duplicates, and closing the duplicate it
just opened. Middle-clicks and Ctrl/Shift-clicks on page links still open a
second copy, so you can still ask for one on purpose, and so do forms and a
link to the page it is on. The part of an address after `#` is not compared.
It is on in the Enhanced preset and up.

For example: a developer messages you a merge request you already have
open, loaded or as an unloaded pin. You click the link; Chrome switches to
your existing Deck tab (loading the pin at its page) rather than opening a
second copy.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/external-links-settings.png"><img src="docs/screenshots/external-links-settings.png" alt="The Reuse tab setting" width="100%" /></picture>
</p>

### Host overrides

Send hostnames to an IP you choose, like a hosts file you can switch on and
off: `app.example.com` goes to your staging server while the address,
certificate check and cookies stay those of `app.example.com`. Turn on
**Host overrides** in Settings (part of the Dev preset), then open the editor
with the ⇄ button beside the search field or **Host overrides…** in a tab's
menu. `*.example.com` covers every subdomain, **Paste hosts file** imports
existing lines, and the toolbar icon shows ⇄ while a route is on.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/host-overrides.png">
    <img src="docs/screenshots/host-overrides.png" alt="The host overrides editor with a route that is on" width="100%" />
  </picture>
</p>

#### In short

- `http://` routes for all tabs need nothing extra. Chrome connects to your
  IP itself.
- `https://`, WebSockets and routes of a single tab need a small helper
  program that you install once. An extension cannot redirect that traffic on
  its own.
- The helper needs no admin rights and does not start with your computer.
  Chrome starts it while a route is on, also right after Chrome opens, and
  stops it when the last route is off or Chrome closes.
- A route for all tabs is not decrypted. A route for a single tab is, on your
  own computer, for the hostnames you listed and only after you trust a
  certificate for them.
- Your traffic is never saved or logged. The helper connects only to the
  servers of the hostnames you listed. It does not update itself or report to
  anyone.
- One command shows what is installed, and one command removes it.

#### What the helper needs

- [Node.js](https://nodejs.org) 20 or newer. Check it with `node --version`.
- Permission in Chrome to talk to the helper. TabDeck asks for it only during
  this setup.
- No admin rights, no account and no AI agent.

| System  | State                                                                                       |
| ------- | ------------------------------------------------------------------------------------------- |
| Windows | Supported for all tabs. `https://` in a single tab needs a certificate that you trust.      |
| Linux   | Supported for all tabs. A single tab does `http://` only: certificates are Windows-only.    |
| macOS   | The installation has not been tested on a real Mac. A single tab does `http://` only there. |

Single-tab `https://` in real Chrome on Windows has not been confirmed yet.

#### Install the helper

The editor shows these steps while a route is on. The file comes from the
extension itself, not from a website.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/host-helper-setup.png">
    <img src="docs/screenshots/host-helper-setup.png" alt="The setup steps for the helper, with the install command" width="100%" />
  </picture>
</p>

1. Click **Allow and download** and accept Chrome's question. The file goes to
   your Downloads folder.
2. Click **Copy command** and run it:
   - **Windows:** open PowerShell from the Start menu, paste and press Enter.
     Do not run it as administrator.
   - **macOS:** open Terminal, paste and press Enter.
   - **Linux:** open a terminal, paste and press Enter.

   If you saved the file somewhere else, open **Saved it somewhere else?** and
   fill in where it is. The command changes with it.

3. Read what the command printed: every file and registry key it wrote, and the
   command that removes them.
4. Click **Connect** in the editor. TabDeck restarts once and the editor says
   **Proxy running**. You can delete the downloaded file now.

When a TabDeck update brings a newer helper, the editor offers it. Nothing is
replaced until you run the new command. Your routes keep working with the old
one, unless the editor says that only `http://` works.

**Moving to the Chrome Web Store version?** An unpacked build has another
extension id than the store version, and the helper only accepts the ids it was
installed for. Run the install command from the new copy once more. The old id
stays allowed until you uninstall the helper.

#### What it puts on your computer

On Windows:

| What                                                | Where                                                                                            | Why                                                                      | Removed by                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `tabdeck-host-helper.mjs`                           | `%LOCALAPPDATA%\TabDeck`                                                                         | The helper, a copy of the file you downloaded                            | `uninstall`                                                  |
| `tabdeck-host-helper.bat`                           | `%LOCALAPPDATA%\TabDeck`                                                                         | Starts the helper with your Node.js                                      | `uninstall`                                                  |
| `com.tabdeck.host_helper.json`                      | `%LOCALAPPDATA%\TabDeck`                                                                         | Tells the browser which program to start and which extension ids may ask | `uninstall`                                                  |
| Five registry keys, each with the path of that file | `HKEY_CURRENT_USER\Software\<browser>\NativeMessagingHosts\com.tabdeck.host_helper` (list below) | How a browser on Windows finds the helper                                | `uninstall`, with parent keys that are then empty            |
| A certificate, only after **Trust certificate…**    | Your user's **Trusted Root Certification Authorities**, issued by `TabDeck host helper`          | Lets the helper answer for the hostnames in it                           | **Remove certificate…** or `uninstall`; Windows asks you     |
| The key of that certificate                         | `%LOCALAPPDATA%\TabDeck\certificates\<thumbprint>.json`                                          | Belongs to the certificate                                               | Together with the certificate; `uninstall` always deletes it |

`<browser>` is `Google\Chrome`, `Chromium`, `Microsoft\Edge`,
`BraveSoftware\Brave-Browser` and `Vivaldi`. All five are written, also for
browsers you do not have. They are for your user account only.

On macOS and Linux there is no registry, and no certificate is made:

| What                                             | macOS                                                          | Linux                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| `tabdeck-host-helper.mjs`, `tabdeck-host-helper` | `~/Library/Application Support/TabDeck`                        | `~/.local/share/tabdeck` (or in `$XDG_DATA_HOME`)                     |
| `com.tabdeck.host_helper.json`, once per browser | `~/Library/Application Support/<browser>/NativeMessagingHosts` | `~/.config/<browser>/NativeMessagingHosts` (or in `$XDG_CONFIG_HOME`) |

It is written for every supported browser that is found, or for Chrome when
none is.

#### What it can and cannot see

**A route for all tabs: not decrypted.** The helper passes `https://` on as it
is, encrypted between the page and the server. It sees the hostname, the port
and how much is sent. Plain `http://` is not encrypted, so the helper can read
that.

**A route for a single tab: decrypted, for the listed hostnames only.** Chrome
does not tell a proxy which tab a request is from, and shares connections
between tabs. So the helper decrypts the traffic on your computer, picks the
tab's server and encrypts it again.

- It can technically read everything sent to and from those hostnames,
  **including passwords and login cookies**. This covers every tab that opens
  them while a tab with such a route is open, not only that tab.
- It does nothing with it. The traffic only passes through: nothing is saved,
  logged or sent anywhere but that site's server.
- It happens only after you click **Trust certificate…** and confirm it in
  Windows. Until then `https://` is blocked in that tab.
- The certificate is made on your computer, is valid for those hostnames only
  and lasts 90 days. It cannot vouch for other sites.
- The helper checks the real server's certificate itself, and refuses a server
  whose certificate is not valid.
- Other websites are never decrypted, and neither are hostnames that you only
  route for all tabs.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/host-single-tab.png">
    <img src="docs/screenshots/host-single-tab.png" alt="A route for a single tab, with what decrypting means and the Trust certificate button" width="100%" />
  </picture>
</p>

What it keeps in memory while it runs: your routes, the number of connections
per IP and the last connection error, which the editor shows.

**What other programs on your computer can do:**

- The helper listens on `127.0.0.1` only, on a port that changes each time.
  Other computers cannot reach it. Any program on this computer can, without a
  password, also one of another user. It can then only reach the hostnames you
  routed. Using the port does not show it your traffic.
- The certificate's key is an ordinary file in your user folder. A program that
  runs as you, or as an administrator, can read it. It could then pretend to be
  those hostnames on this computer. Other apps that use Windows' certificate
  list trust the certificate too. Remove it when you are done.
- A program that runs as you can also change the helper's files, like any other
  file of yours.

#### Check it yourself

The helper can tell you what is installed, for which extension ids, and which
certificates are trusted and until when. This changes nothing:

```powershell
# Windows (PowerShell)
node "$env:LOCALAPPDATA\TabDeck\tabdeck-host-helper.mjs" status
```

```bash
# macOS
node "$HOME/Library/Application Support/TabDeck/tabdeck-host-helper.mjs" status
# Linux
node "$HOME/.local/share/tabdeck/tabdeck-host-helper.mjs" status
```

Or look without the helper. In PowerShell:

```powershell
# The registry key for Chrome, and the file it points to
reg query "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.tabdeck.host_helper"
Get-Content "$env:LOCALAPPDATA\TabDeck\com.tabdeck.host_helper.json"
# Every file
Get-ChildItem -Recurse "$env:LOCALAPPDATA\TabDeck"
# The certificates. No output means there are none
Get-ChildItem Cert:\CurrentUser\Root | Where-Object Subject -like "*TabDeck host helper*" |
  Format-List Subject, NotAfter, Thumbprint
```

On macOS and Linux:

```bash
# macOS
ls -l "$HOME/Library/Application Support/TabDeck"
cat "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts/com.tabdeck.host_helper.json"
# Linux
ls -l ~/.local/share/tabdeck
cat ~/.config/google-chrome/NativeMessagingHosts/com.tabdeck.host_helper.json
```

`allowed_origins` in that file lists the extensions that may start the helper.
Compare it with TabDeck's id on `chrome://extensions`.

The source is in
[`apps/chrome-host-helper/src`](https://github.com/SanderCokart/browser-deck/tree/main/apps/chrome-host-helper/src).
The installed file is a readable script that you can open in an editor.

#### Remove it completely

Removing TabDeck from Chrome does not remove the helper. Turn your routes off
first, so that it is not running, then run:

```powershell
# Windows (PowerShell)
node "$env:LOCALAPPDATA\TabDeck\tabdeck-host-helper.mjs" uninstall
```

```bash
# macOS
node "$HOME/Library/Application Support/TabDeck/tabdeck-host-helper.mjs" uninstall
# Linux
node "$HOME/.local/share/tabdeck/tabdeck-host-helper.mjs" uninstall
```

It removes the files, the registry keys, the folders that are empty after that,
and every certificate with its key. Windows asks you to confirm each
certificate. If you say no, the certificate stays in Windows but its key is
gone, so the helper can no longer use it. The command says so and tells you how
to remove it.
It removes the helper for every copy of TabDeck. The file in your Downloads
folder is yours to delete.

If you installed with `--user-data-dir`, use the command that the installer
printed.

**By hand on Windows**, without Node.js:

1. Run `certmgr.msc`. Under **Trusted Root Certification Authorities** →
   **Certificates**, delete the ones issued by `TabDeck host helper`. There are
   none if you never trusted one.
2. Delete the folder and the five registry keys in PowerShell:

   ```powershell
   Remove-Item -Recurse "$env:LOCALAPPDATA\TabDeck"
   "Google\Chrome", "Chromium", "Microsoft\Edge", "BraveSoftware\Brave-Browser", "Vivaldi" |
     ForEach-Object { reg delete "HKCU\Software\$_\NativeMessagingHosts\com.tabdeck.host_helper" /f }
   ```

**By hand on macOS and Linux:** delete the folder and the
`com.tabdeck.host_helper.json` files listed under
[What it puts on your computer](#what-it-puts-on-your-computer).

#### Good to know

A route is for **Only this tab** or for all tabs, so one tab can show staging
while another shows production. A tab keeps its own routes while it is
unloaded, after Chrome restarts, and when you reopen it.

- **A route that cannot work does not load** (`ERR_PROXY_CONNECTION_FAILED`, or
  `ERR_BLOCKED_BY_CLIENT` for a single tab), instead of quietly reaching the
  real server. Turn the route off to go back to normal.
- **Some dev servers need the helper for `http://` too.** Without it, a server
  is asked for the whole address, which nginx handles but Vite does
  not: its scripts do not load.
- **Turning Host overrides off in Settings stops every route.** They are kept
  and work again once you turn it back on.
- **While a route is on, Deck decides Chrome's proxy.** Hosts you did not
  route connect directly, so a company or system proxy is skipped until every
  route is off. If another extension controls the proxy, the editor says so.
- **A link that opens a new tab does not take a single tab's routes along.** A
  site's service worker and shared workers do not follow them either, and sites
  that ask for a client certificate do not work in it.
- A single-tab route for `*.example.com` covers one level over `https://`:
  `a.example.com`, not `a.b.example.com`.
- A single-tab route to a server with a certificate from your company or mkcert
  needs Node.js 22.15 or newer. Older versions do not know the authorities your
  system trusts, so the helper refuses that server.
- **Remove certificate…** shows once no route that is on uses the certificate.
- `localhost` and `*.localhost` cannot be routed: Chrome never sends them to
  a proxy.
- Incognito windows use the routes only with **Allow in Incognito** on.

### AI agents (MCP)

Claude, Cursor and other MCP clients can drive this same deck through
Chrome Deck's MCP server, [`chrome-mcp`](../chrome-mcp/README.md). Its 24
`chrome_*` tools address tabs by Deck id, so they reach unloaded pins and
essentials as easily as loaded tabs:

- list spaces, folders and tabs, loaded or not
- create, rename and move spaces, folders and tabs in one patch
  (`chrome_apply_patch`), then activate, close, unload or move them
- set timers, tab todos and tabless todos, traffic-light colours and tags
- read and edit a pin's remembered page, and detect GitHub and GitLab
  issue and request tabs

**Setup.** Every Chrome Deck release attaches `chrome-deck-mcp.mjs`, one
self-contained file that needs Node.js 20 or newer. In Settings (Dev
preset), tick **AI agents (MCP) → Let a local MCP server control Chrome**,
copy the token, and register the server with your client using that
token. The [chrome-mcp guide](../chrome-mcp/README.md#install) has the
download commands and client configs.

The server listens on `127.0.0.1:47653` only, and the extension must
present the token from your settings, so nothing else on your machine or
on the web can drive Chrome through it. Turning the module off deletes
the token. Zen Deck's MCP server uses port 47652, so one agent can drive
both browsers at once.

## Keyboard shortcuts

Bind these at `chrome://extensions/shortcuts`:

| Keys          | Action                                   |
| :------------ | :--------------------------------------- |
| `Alt+F`       | Open / close the tab search              |
| `Alt+S`       | Open / close the side panel              |
| `Ctrl+W`      | Close the tab the Deck way (pins unload) |
| `Alt+Shift+→` | Next space                               |
| `Alt+Shift+←` | Previous space                           |
| `Alt+R`       | Rename the current tab                   |
| `Alt+T`       | Set a timer on the current tab           |

In the search: `↑`/`↓` move, `←`/`→` jump, `Tab` switches pane, `Enter`
opens, `Escape` closes, `Shift+Enter` runs a `>` command, a web search, or
adds an `@` todo. In the side panel: arrows move the cursor, `Enter` opens,
`Ctrl+A` selects all visible, `Delete` closes the pick, `Escape` clears it.

## How it works in Chrome

Chrome gives extensions far less of the browser than Zen's privileged
experiment APIs. The shape above is what falls out of working around each
limit:

- **Nothing draws over Chrome's own UI.** The search is an iframe of the
  extension's popup page, injected into the active page on `Alt+F` over a
  closed shadow root. It covers the page area — everything below the tab
  strip and toolbar — and cannot run on `chrome://` pages, the stock New
  Tab page or the Web Store, where the toolbar popup stands in instead. The
  frame carries the host page's used colour scheme (passed by the content
  script): Chrome paints a frame's canvas opaque when it differs from the
  page's, which on sites like YouTube — no declared scheme, so used as
  light, with darkness from its own CSS — covered the page in black behind
  the deck.
- **Deck owns the tab list because Chrome has no spaces, essentials or
  parked tabs.** Spaces, essentials, pins, folders and names are Deck
  state; a window shows one space, a Deck tab is live in one window, and
  other windows keep a lightweight placeholder page (its last screenshot,
  title live) where the tab went. Changing space, dragging across windows
  and picking from the panel all move the real Chrome tab along.
- **`Ctrl+W` can only be replaced by hand.** A page cannot cancel it and
  Chrome refuses it as a suggested key, but once the user binds it to the
  extension's command, Chrome stops closing tabs itself — so the handler
  becomes the only thing that closes them, and lands the window on a real
  page rather than a New Tab when one was showing.
- **Unloading is removing the Chrome tab.** Chrome cannot create a tab that
  starts unloaded, so a pin coming back loads briefly before it is parked
  (or stays loaded while you look at it). `tabs.discard` is never the
  mechanism; the Deck row is the record.
- **Sounds need a gesture Chrome will not give the frame.** The overlay
  iframe's audio context stays suspended, so the background keeps an
  offscreen document that renders the open/close voice and plays it.
- **Tab names are Deck's.** Chrome replaces title overrides, so the strip
  keeps the page title; Deck paints its own names in the panel and search,
  including the `ISSUE:`/`MR:`/`PR:` auto-names it reads from GitHub and
  GitLab pages on load.

## Known limits

- The search cannot overlay `chrome://` pages, the Web Store or (without
  its override) the stock New Tab page; the popup stands in there.
- Deck names do not appear in Chrome's tab strip — Chrome has no API for
  that. Titles there are the pages' own.
- [Host overrides](#host-overrides) need a one-time helper install for
  `https://` and for routes of a single tab, whose `https://` traffic the
  helper decrypts on your computer (Windows only for now).
- AI-agent (MCP) control runs through the separate `chrome-mcp` server,
  opt-in in Settings (Dev preset) with a token; nothing connects until
  you pair it.
- Tree-style nested folders are a Zen feature; Deck folders are one level
  deep, in a pinned or a normal section.
- Incognito uses the popup fallback and needs **Allow in Incognito** on the
  extension's details page if you want it there at all.

## Development

Install once at the repository root, then work in this app:

```bash
pnpm install            # at the root; one lockfile for the monorepo
cd apps/chrome-deck
pnpm build              # .output/chrome-mv3 → chrome://extensions → Load unpacked
pnpm dev                # live-reloading dev build
pnpm check              # tsc + eslint + vitest
pnpm verify:commands    # the `>` commands, end-to-end in real Chromium (Playwright)
pnpm verify:reuse       # Reuse tab: links from another app and from pages
pnpm verify:host-tabs   # host overrides of a single tab, in two tabs at once; changes nothing on the computer
pnpm verify:hosts       # host overrides end-to-end: Chrome alone, then with the installed helper
pnpm verify:mcp         # chrome-mcp end-to-end: real extension + spawned server over stdio
```

README stills come from a mocked UI harness, not from a live Chrome. They
render the real search, side panel, New Tab, settings and timer window
against demo data shaped like Deck's own snapshot:

```bash
pnpm screenshots        # Playwright captures into docs/screenshots/ (+ dark/)
pnpm screenshots:dev    # serve the harness at http://127.0.0.1:4178/screenshots/index.html?scene=sidebar
pnpm recordings         # Playwright flows → docs/recordings/*.mp4 + docs/gifs/*.gif (ffmpeg)
```

Scenes: `search-omnibar`, `sidebar`, `newtab`, `search-popup`,
`shortcut-notice`, `timers-from-search`, `timer-form`, `display-settings`,
`custom-colors-settings`, `timer-popup`. The capture list itself is in
`screenshots/capture.spec.ts`; add a capture there when a feature needs a
shot, then regenerate. Recordings are the flows in
`scripts/record-videos.mjs` against the same harness; add a flow there
when a feature needs movement, then regenerate. Stills are captured in
both colour schemes (`docs/screenshots/` and `docs/screenshots/dark/`);
recordings are dark-only, like Zen Deck's GIFs. This README embeds the
GIFs: GitHub strips `<video>` tags that point at files in the repository,
so the MP4s are kept for posts and store listings.

## Releasing Chrome Deck

Releases come from this monorepo, tagged `chrome-deck@X.Y.Z`: Zen Deck's
updater only trusts plain-semver tags with a `-firefox.zip` asset, so it
skips these. They are prereleases by default; `--full` makes a full
release. Either way the script passes `--latest=false`: GitHub's "Latest"
must stay on Zen Deck, because older Zen Deck installs read it for updates
and Zen Deck's MCP install command downloads from `releases/latest`.

```bash
pnpm release patch --dry-run --generate-notes   # preview
pnpm release 1.0.0 --title "Deck, owned" --notes-file docs/releases/v1.0.0.md
```

The script requires a clean working tree and an authenticated GitHub CLI,
bumps `package.json`, builds and zips, verifies the built manifest
(name + version), builds the `chrome-mcp` server, commits, tags, pushes,
and creates the release with the zip and `chrome-deck-mcp.mjs` attached.
Minor and major releases (`x.y.0`) need `--title`; patch
releases stay `chrome-deck@X.Y.Z`. Draft notes live in
[`docs/releases/`](docs/releases/v1.0.0.md).

## Project structure

| Path                                  | Holds                                                                                                                                |
| :------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------- |
| `entrypoints/`                        | WXT entry points: background, overlay content script, popup, side panel, New Tab, settings / options, timer popup, offscreen audio   |
| `features/deck-state/`                | The Deck-owned tab model: pure reducer, storage, the Chrome adapter that keeps real tabs in step                                     |
| `features/sidebar/`                   | The side panel tab list (`TabSidebar`): sections, drag-and-drop, picks, space bar                                                    |
| `features/deck/`                      | The message router and snapshot the search UI reads                                                                                  |
| `features/forge/`                     | GitHub/GitLab page reading, auto-names, labels, target branches, organize                                                            |
| `features/search/`                    | Overlay injection, required-shortcut list, transition sounds                                                                         |
| `features/settings/`                  | Settings window mount and data wipe                                                                                                  |
| `features/bridge/`                    | chrome-mcp bridge: offscreen WebSocket client, Deck-id command handlers, settings pairing module (server lives in `apps/chrome-mcp`) |
| `features/timers/`, `features/todos/` | Popup windows and background alarms for tabbed and tabless timers/todos                                                              |
| `scripts/verify-commands.mjs`         | End-to-end `>` command checks against the built extension in Chromium (`pnpm verify:commands`)                                       |
| `scripts/verify-mcp.mjs`              | End-to-end chrome-mcp checks: real extension paired with the spawned server over stdio (`pnpm verify:mcp`)                           |
| `scripts/record-videos.mjs`           | README recordings from the harness (`pnpm recordings`)                                                                               |
| `screenshots/`                        | The mocked harness and capture list behind `docs/screenshots/`                                                                       |
| `@browser-deck/deck`                  | The shared search UI both Deck apps render (`packages/deck`)                                                                         |

## Credits and license

Chrome Deck is a fork, through Zen Deck, of **Anton Dobrovinskiy's**
[Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search) (MIT).
Look and interface sounds come from **Shu Ding's**
[SPEC-01](https://github.com/shuding/spec-01) hardware kit.

MIT — see [LICENSE](LICENSE), the license text carried from the
original project.

If Chrome Deck is useful to you, you can [buy me a coffee](https://buymeacoffee.com/sandercokart) to support its development.
