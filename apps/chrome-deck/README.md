<p align="center">
  <img src="icon.png" alt="Chrome Deck logo" width="128" height="128" />
</p>

<h1 align="center">Chrome Deck</h1>

<p align="center">
  <strong>A tab search that does something with your tabs.</strong><br />
  Your tabs, issues, pull requests, todos and timers in one deck.
</p>

<p align="center">
  <a href="https://sandercokart.github.io/browser-deck/chrome-deck/"><strong>Documentation</strong></a>
  ·
  <a href="https://chromewebstore.google.com/detail/fbfagdcgnkmanphipeceofighmnmdgee">Chrome Web Store</a>
  ·
  <a href="#install">Install</a>
  ·
  <a href="#every-feature">Every feature</a>
  ·
  <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/chrome-search.png">
    <img src="docs/screenshots/chrome-search.png" alt="Chrome Deck over a page in Chrome: tabs, spaces, todos, and GitHub and GitLab issues and requests" width="100%" />
  </picture>
</p>

Chrome already has a tab search. It finds an open tab and takes you there, and
that is where it stops. Chrome Deck starts there.

Press `Alt+F` and everything you have open is in one place. Search it, filter it,
and act on all of it at once: close every match, move them to a space, set a timer,
make it a todo. It is free and open source, with no account and no analytics.

## Made for developers

Half your tabs are issues, pull requests and merge requests, and they all look the
same. Chrome Deck recognises them and gives them a list of their own.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/issue-navigator.png">
    <img src="docs/screenshots/issue-navigator.png" alt="Issues, pull requests and merge requests grouped by project, with their labels" width="820" />
  </picture>
</p>

- **GitHub, GitLab and your own server.** Nothing to connect: it works from the tabs
  you already have open.
- **Each request under its issue**, or under its target branch.
- **Clear names by themselves:** `ISSUE: #123 - …`, `PR: #45 - …`, `MR: !88 - …`.
- **Labels from the page**, and your own tags beside them.
- **Straight to it:** type `#` for issues, `!` for requests, or `ref:#123` for an
  issue with everything that belongs to it.

[How issues and requests work](https://sandercokart.github.io/browser-deck/chrome-deck/issues-and-requests)

## As simple as you want

Not a developer? One slider in Settings decides how much you see, and every feature
also has its own switch.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/complexity-settings.png">
    <img src="docs/screenshots/complexity-settings.png" alt="The complexity slider, with a switch per feature" width="760" />
  </picture>
</p>

| Preset       | For                              | You get                                                            |
| :----------- | :------------------------------- | :----------------------------------------------------------------- |
| **Simple**   | Finding tabs                     | A compact search with filters and commands, and the side panel     |
| **Enhanced** | Everyday use                     | Also timers, folders in the search, and links that reuse a tab     |
| **Pro**      | Many tabs and projects           | Also the full-window deck, with spaces, todos and colours          |
| **Dev**      | Working with issues and requests | Everything, with the issue navigator, tags, host overrides and MCP |

New to it? [A short setup](https://sandercokart.github.io/browser-deck/chrome-deck/install#set-it-up)
asks how you want it, with a preview of every choice. Then a
[tutorial](https://sandercokart.github.io/browser-deck/chrome-deck/settings#tutorial) shows you
what you turned on, on tabs of its own.

## See it work

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Search everything</strong><br />
      Every space at once, loaded or not.
      <br /><br />
      <img src="docs/gifs/search-typing.gif" alt="Typing filters tabs, issues and todos together" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>Act on every match</strong><br />
      <code>&gt;close * search</code> closes them all. You see which first.
      <br /><br />
      <img src="docs/gifs/command-close.gif" alt="Typing a close command and running it" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Issues your way</strong><br />
      By issue or by target branch.
      <br /><br />
      <img src="docs/gifs/grouping-toggle.gif" alt="Switching the navigator from by-issue to by-branch grouping" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>Filter precisely</strong><br />
      By colour, tag, space, folder, timer or todo.
      <br /><br />
      <img src="docs/gifs/query-operator.gif" alt="Completing the status filter" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Todos in a sentence</strong><br />
      <code>@call Sam in 20m</code> is a todo with a timer.
      <br /><br />
      <img src="docs/gifs/custom-todo.gif" alt="Adding a todo with a timer from one sentence" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>Timers as you say them</strong><br />
      <code>friday at 5pm</code>, or <code>every 25 minutes</code>.
      <br /><br />
      <img src="docs/gifs/timer-form.gif" alt="Typing a time in plain language" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Split view</strong><br />
      Drop a tab on another one.
      <br /><br />
      <img src="docs/gifs/split-view.gif" alt="Dropping a tab on another one opens both side by side" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>Folders in folders</strong><br />
      Real ones, for tabs you want to keep.
      <br /><br />
      <img src="docs/gifs/folder-nest.gif" alt="Dragging a folder into another one, and a tab into the folder inside it" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Spaces with their own look</strong><br />
      A colour, texture and icon for each.
      <br /><br />
      <img src="docs/gifs/space-switch.gif" alt="Switching between spaces that each have their own theme" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>Drag to organise</strong><br />
      In the side panel and in the search.
      <br /><br />
      <img src="docs/gifs/sidebar-drag.gif" alt="Dragging a tab above the divider, then into a folder" width="100%" />
    </td>
  </tr>
</table>

## A sidebar for Chrome

Chrome has no spaces, no real folders, and closing a tab means losing it. `Alt+S`
opens a side panel that has all of that. **The list is what you want to keep. A
Chrome tab is only what you are using right now.** Close a pinned page and it stays
in the list, dimmed, using no memory, one click away.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/space-theme.png">
    <img src="docs/screenshots/space-theme.png" alt="Chrome with Chrome Deck's side panel open, in a space with its own colour" width="100%" />
  </picture>
</p>

Keep it open and you hardly look at Chrome's own tab strip any more. That is the
idea: [leave Chrome's tabs behind](https://sandercokart.github.io/browser-deck/chrome-deck/side-panel#leave-chromes-tabs-behind). But you
do not have to. The search works just as well on its own.

## Every feature

The name in brackets is the first preset that has it. Each one links to its page in
the documentation.

<!-- features:start (written by `pnpm docs:features`) -->

- **Find anything**
  - [Search every space at once](https://sandercokart.github.io/browser-deck/chrome-deck/search): By title, address or the name you gave a tab, loaded or not.
  - [Filters](https://sandercokart.github.io/browser-deck/chrome-deck/filters-and-commands#filters): Narrow the list while you type.
    - `status:red` · `is:todo` · `space:Work` · `in:Folder` · `timer:on` · `tag:Bug` · `ref:#123` · `-word`
  - [Web search from the same field](https://sandercokart.github.io/browser-deck/chrome-deck/search#search-the-web): Google, DuckDuckGo, Bing, Brave, Kagi, Startpage or Ecosia. Addresses open directly.
  - [The search as your New Tab page](https://sandercokart.github.io/browser-deck/chrome-deck/search#new-tab): Every new tab opens on everything you have.
  - [Full-window deck](https://sandercokart.github.io/browser-deck/chrome-deck/search) _(Pro)_: Tabs, issues, todos and timers side by side.
- **GitHub and GitLab**
  - [Detects your work](https://sandercokart.github.io/browser-deck/chrome-deck/issues-and-requests): Issues, pull requests and merge requests, on github.com, gitlab.com and your own server.
    - `#` lists issues · `!` lists requests · `ref:#123` shows an issue with its requests
  - [Names your tickets for you](https://sandercokart.github.io/browser-deck/chrome-deck/issues-and-requests#names): `ISSUE: #123 - …`, `PR: #45 - …`, `MR: !88 - …`.
  - [A navigator of their own](https://sandercokart.github.io/browser-deck/chrome-deck/issues-and-requests#the-navigator) _(Dev)_: Grouped by project, beside your tabs.
    - Requests under the issue they belong to · Or by target branch · Sort by number or by recent use · Open all, and Pin unpinned
  - [Labels and target branches](https://sandercokart.github.io/browser-deck/chrome-deck/issues-and-requests#labels-and-branches) _(Dev)_: Read from the page and shown on the row.
- **Keep tabs in order**
  - [Side panel](https://sandercokart.github.io/browser-deck/chrome-deck/side-panel): Your tab list, always in view: essentials, pins, folders, tabs and spaces.
  - [Drag to organise](https://sandercokart.github.io/browser-deck/chrome-deck/side-panel#drag-to-organise): Pin, reorder, file into folders, or move to another space.
  - [Split view](https://sandercokart.github.io/browser-deck/chrome-deck/side-panel#split-view): Drop a tab on another one to see both side by side.
  - [Pins that remember their page](https://sandercokart.github.io/browser-deck/chrome-deck/organise#pins): Close one and it unloads. After a restart it is back on the page it remembers.
  - [Essentials](https://sandercokart.github.io/browser-deck/chrome-deck/organise#essentials): Up to twelve tiles, shared by every space.
  - [Spaces](https://sandercokart.github.io/browser-deck/chrome-deck/organise#spaces): The side panel is one space; Alt+F lists every space's tabs.
    - A colour and texture for each · 2,212 icons, any emoji or your own image
  - [Folders](https://sandercokart.github.io/browser-deck/chrome-deck/organise#folders): Folders inside folders, for pins and for normal tabs.
  - [Several tabs at once](https://sandercokart.github.io/browser-deck/chrome-deck/organise#several-tabs-at-once): Pick with `Ctrl`- or `Shift`-click, then act on all of them.
    - Copy all links · Close or unload · Pin · Duplicate · Move to a folder · Bookmark
  - [Reuse an open tab](https://sandercokart.github.io/browser-deck/chrome-deck/organise#reuse-an-open-tab) _(Enhanced)_: A link from Slack or your mail opens the tab you already have, not a copy.
  - [Reopen closed tabs](https://sandercokart.github.io/browser-deck/chrome-deck/side-panel#right-click): Unloaded ones too.
- **Act on many tabs**
  - [Commands](https://sandercokart.github.io/browser-deck/chrome-deck/filters-and-commands#commands): `>close * search` closes every match. You see which tabs before you run it.
    - `>close` `>delete` `>open` `>reload` · `>group` `>space` `>dedupe` · `>todo` `>done` `>timer` `>alarm` · `>fold` `>unfold` `>clear-todos`
  - [Quick actions](https://sandercokart.github.io/browser-deck/chrome-deck/mark-tabs#quick-actions): Choose the buttons on each row, and make your own.
    - A timer of a set length · A tag or a colour · Duplicate or close · Your own name and icon
  - [Copy link](https://sandercokart.github.io/browser-deck/chrome-deck/mark-tabs#quick-actions): One click on a row.
- **Remember why it is open**
  - [Your own names](https://sandercokart.github.io/browser-deck/chrome-deck/mark-tabs#names): `Alt+R` renames a tab, and the search finds it by that name.
  - [Timers](https://sandercokart.github.io/browser-deck/chrome-deck/todos-and-timers#timers) _(Enhanced)_: Written the way you say it.
    - `45m`, `friday at 5pm` · Repeating: `every weekday at 9am` · A notification that opens the tab · Without a tab: `>alarm stretch in 20m`
  - [Todos](https://sandercokart.github.io/browser-deck/chrome-deck/todos-and-timers#todos) _(Pro)_: Mark a tab, or type one: `@call Sam in 20m`.
  - [Status colours](https://sandercokart.github.io/browser-deck/chrome-deck/mark-tabs#colours) _(Pro)_: Red, orange or green. You decide what they mean.
  - [Tags](https://sandercokart.github.io/browser-deck/chrome-deck/mark-tabs#tags) _(Dev)_: Your own coloured tags on issues and requests.
- **Make it yours**
  - [Complexity slider](https://sandercokart.github.io/browser-deck/chrome-deck/settings#complexity): Four presets, and a switch for every feature.
  - [Setup](https://sandercokart.github.io/browser-deck/chrome-deck/install#set-it-up): Eight short steps to make it yours, with a preview of every choice.
  - [Tutorial](https://sandercokart.github.io/browser-deck/chrome-deck/settings#tutorial): A tour of what you have turned on, where you try things yourself.
  - [Look](https://sandercokart.github.io/browser-deck/chrome-deck/settings#look): Shape it until it fits.
    - Light, dark or system · Your own colours · Transparency · Font size and density · Gaps · Opening animation
  - [Sound](https://sandercokart.github.io/browser-deck/chrome-deck/settings#sound): Clicks and chimes like a real device, or silence.
  - [Export and import](https://sandercokart.github.io/browser-deck/chrome-deck/settings#move-to-another-browser-or-account): Everything in one file, for another account or as a backup.
  - [Settings sync](https://sandercokart.github.io/browser-deck/chrome-deck/settings#sync-your-settings): The same settings, quick actions and tags in every Chrome with your account. Off until you turn it on.
- **For development**
  - [Host overrides](https://sandercokart.github.io/browser-deck/chrome-deck/host-overrides) _(Dev)_: Send a hostname to another server, for one tab or for all. `https://` needs a helper program.
  - [AI agents (MCP)](https://sandercokart.github.io/browser-deck/chrome-deck/ai-agents) _(Dev)_: 27 tools for Claude, Cursor and others. Off until you turn it on.

<!-- features:end -->

## Install

You need Chrome 130 or newer.

1. **[Add it from the Chrome Web Store](https://chromewebstore.google.com/detail/fbfagdcgnkmanphipeceofighmnmdgee).**
   It is called **TabDeck for Google Chrome™** there, because Google does not allow
   "Chrome" as an extension's name.
2. Set the shortcuts at `chrome://extensions/shortcuts`. Chrome does not fill them all
   in by itself.

Rather without the store? Every
[Chrome Deck release](https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true)
has a zip to
[load by hand](https://sandercokart.github.io/browser-deck/chrome-deck/install#from-github).

| Press                         | To                                                           |
| :---------------------------- | :----------------------------------------------------------- |
| `Alt+F`                       | Open the search                                              |
| `Alt+S`                       | Open the side panel                                          |
| `Ctrl+W`                      | Close a tab. A pin goes back to its page first, then unloads |
| `Alt+Shift+→` / `Alt+Shift+←` | Go to the next or previous space                             |
| `Alt+R`                       | Rename the tab                                               |
| `Alt+T`                       | Set a timer on the tab                                       |
| `Alt+Shift+D`                 | Duplicate the tab                                            |

[Installing and updating, step by step](https://sandercokart.github.io/browser-deck/chrome-deck/install)

## Is it safe?

Chrome warns that it can "read and change all your data on all websites", because it
shows the search on top of any page. In practice:

- **Your tabs stay on your computer.** No account, no analytics, no server of ours.
- **It reads the text of GitHub and GitLab issue pages only**, for names and labels.
- **It goes online for a few named reasons**, such as a web search you start or the
  target branch of a request.
- **Host overrides and AI agents are off** until you turn them on.

[Every permission and connection, explained](https://sandercokart.github.io/browser-deck/chrome-deck/privacy-and-security) ·
[Privacy policy](https://sandercokart.github.io/browser-deck/privacy/)

### Host overrides

Sending an `https://` hostname, or a single tab, to another server needs a small
helper program that you install yourself. Read
[what it puts on your computer, what it can see and how to remove it](https://sandercokart.github.io/browser-deck/chrome-deck/host-overrides)
before you do.

## More

- [Documentation](https://sandercokart.github.io/browser-deck/chrome-deck/) · [Questions and limits](https://sandercokart.github.io/browser-deck/chrome-deck/questions) · [Release notes](https://sandercokart.github.io/browser-deck/chrome-deck/releases) · [AI agents (MCP)](https://sandercokart.github.io/browser-deck/chrome-deck/ai-agents)
- [Contributing](CONTRIBUTING.md): build, test, release, and how it works inside
- [Zen Deck](../zen-deck/README.md), its twin for Zen Browser. Together they are [Browser Deck](../../README.md)

## Credits and license

Chrome Deck is a fork, through Zen Deck, of **Anton Dobrovinskiy's**
[Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search). The look and
the sounds come from **Shu Ding's** [SPEC-01](https://github.com/shuding/spec-01).

[MIT license](LICENSE). Google Chrome is a trademark of Google LLC. This project is not
made or endorsed by Google.
