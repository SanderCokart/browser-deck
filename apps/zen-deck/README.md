<p align="center">
  <img src="icon.png" alt="Zen Deck logo" width="128" height="128" />
</p>

<h1 align="center">Zen Deck</h1>

<p align="center">
  <strong>Every tab of every space, in one deck.</strong><br />
  Search, commands, issues, pull requests, todos and timers for Zen Browser.
</p>

<p align="center">
  <a href="https://sandercokart.github.io/browser-deck/zen-deck/"><strong>Documentation</strong></a>
  ·
  <a href="https://github.com/SanderCokart/browser-deck/releases/latest">Download</a>
  ·
  <a href="#install">Install</a>
  ·
  <a href="#every-feature">Every feature</a>
  ·
  <a href="https://buymeacoffee.com/sandercokart">Buy me a coffee</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/search-omnibar.png">
    <img src="docs/screenshots/search-omnibar.png" alt="Zen Deck over Zen Browser: essentials, folders, spaces, todos, and GitHub and GitLab issues and requests" width="100%" />
  </picture>
</p>

[Zen Browser](https://zen-browser.app/) has a great sidebar. Zen Deck keeps all of it,
and adds what a sidebar cannot do: put everything you have open in one place, and let
you act on it.

Press `Alt+F` and search every space at once. Filter it, close every match, move them,
set a timer, make it a todo. It works on Zen's own tabs, so your sidebar follows at
once. It is free and open source, with no account and no analytics.

## Made for developers

Half your tabs are issues, pull requests and merge requests, and they all look the
same. Zen Deck recognises them and gives them a list of their own.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dark/issue-navigator.png">
    <img src="docs/screenshots/issue-navigator.png" alt="Issues, pull requests and merge requests grouped by project, with their labels" width="820" />
  </picture>
</p>

- **GitHub, GitLab and your own server.** Nothing to connect: it works from the tabs
  you already have open.
- **Grouped by project and target branch**, with the labels from the page and your own
  tags beside them.
- **A clear name with one key:** `Alt+R` writes `ISSUE: #123 - …`, `PR: #45 - …` or
  `MR: !88 - …`.
- **Into Zen folders with one button**, each request with its issue.
- **Straight to it:** type `#` for issues, `!` for requests, or `ref:#123` for an
  issue with everything that belongs to it.

[How issues and requests work](https://sandercokart.github.io/browser-deck/zen-deck/issues-and-requests)

## As simple as you want

Not a developer? One slider in Settings decides how much you see, and every feature
also has its own switch.

|                          Simple                          |                                   Enhanced                                   |
| :------------------------------------------------------: | :--------------------------------------------------------------------------: |
| ![One compact list](docs/screenshots/concept-simple.png) | ![With timers and row buttons](docs/screenshots/concept-enhanced-timers.png) |

| Preset       | For                              | You get                                                            |
| :----------- | :------------------------------- | :----------------------------------------------------------------- |
| **Simple**   | Finding tabs                     | A compact search, with filters and commands                        |
| **Enhanced** | Everyday use                     | Also timers, folders, the tab menu, and links that reuse a tab     |
| **Pro**      | Many tabs and projects           | Also the full-window deck, with spaces, todos and colours          |
| **Dev**      | Working with issues and requests | Everything, with the issue navigator, tags, host overrides and MCP |

New to it? [A short setup](https://sandercokart.github.io/browser-deck/zen-deck/install#set-it-up)
asks how you want it, with a preview of every choice. Then a
[tutorial](https://sandercokart.github.io/browser-deck/zen-deck/settings#tutorial) shows you
what you turned on, on tabs of its own.

## See it work

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Search everything</strong><br />
      <code>Alt+F</code> opens it over any page.
      <br /><br />
      <img src="docs/gifs/search-omnibar.gif" alt="The search opening over the browser window" width="100%" />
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
      <strong>Issues into folders</strong><br />
      File every ticket with its requests.
      <br /><br />
      <img src="docs/gifs/organize-tabs.gif" alt="Filing issue and request tabs into Zen folders" width="100%" />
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
      <strong>Every timer in one list</strong><br />
      Jump to its tab, change it or clear it.
      <br /><br />
      <img src="docs/gifs/timers-from-search.gif" alt="Opening the list of running timers" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Spaces with their own look</strong><br />
      A colour, texture and icon for each.
      <br /><br />
      <img src="docs/gifs/space-theme.gif" alt="Choosing a colour and a texture for a space" width="100%" />
    </td>
    <td width="50%" valign="top">
      <strong>Drag to organise</strong><br />
      Zen's sidebar follows at once.
      <br /><br />
      <img src="docs/gifs/tab-drag.gif" alt="Dragging a tab above the divider, then into a folder" width="100%" />
    </td>
  </tr>
</table>

## Every feature

The name in brackets is the first preset that has it. Each one links to its page in
the documentation.

<!-- features:start (written by `pnpm docs:features`) -->

- **Find anything**
  - [Search every space at once](https://sandercokart.github.io/browser-deck/zen-deck/search): By title, address or the name you gave a tab.
  - [Filters](https://sandercokart.github.io/browser-deck/zen-deck/filters-and-commands#filters): Narrow the list while you type.
    - `status:red` · `is:todo` · `space:Work` · `in:Folder` · `timer:on` · `tag:Bug` · `ref:#123` · `-word`
  - [Web search from the same field](https://sandercokart.github.io/browser-deck/zen-deck/search#search-the-web): Google, DuckDuckGo, Bing, Brave, Kagi, Startpage or Ecosia. Addresses open directly.
  - [Full-window deck](https://sandercokart.github.io/browser-deck/zen-deck/search) _(Pro)_: Tabs, issues, todos and timers side by side.
- **GitHub and GitLab**
  - [Detects your work](https://sandercokart.github.io/browser-deck/zen-deck/issues-and-requests): Issues, pull requests and merge requests, on github.com, gitlab.com and your own server.
    - `#` lists issues · `!` lists requests · `ref:#123` shows an issue with its requests
  - [Names a ticket with one key](https://sandercokart.github.io/browser-deck/zen-deck/issues-and-requests#names): `Alt+R` writes `ISSUE: #123 - …`, `PR: #45 - …` or `MR: !88 - …`.
  - [A navigator of their own](https://sandercokart.github.io/browser-deck/zen-deck/issues-and-requests#the-navigator) _(Dev)_: Grouped by project, beside your tabs.
    - Requests under their target branch · Sort by number or by recent use · File them into Zen folders with one button
  - [Labels and target branches](https://sandercokart.github.io/browser-deck/zen-deck/issues-and-requests#labels-and-branches) _(Dev)_: Read from the page and shown on the row.
- **Keep tabs in order**
  - [Drag to organise](https://sandercokart.github.io/browser-deck/zen-deck/organise#drag-tabs): Pin, reorder, file into folders, or move to another space.
  - [Pins that remember their page](https://sandercokart.github.io/browser-deck/zen-deck/organise#pins) _(Enhanced)_: Change the page a pin or essential goes back to.
  - [Essentials](https://sandercokart.github.io/browser-deck/zen-deck/organise#essentials) _(Pro)_: Rename them, which Zen itself does not offer.
  - [Spaces](https://sandercokart.github.io/browser-deck/zen-deck/organise#spaces) _(Pro)_: Your Zen spaces, in the search.
    - A colour and texture for each · 2,212 icons, any emoji or your own image
  - [Folders](https://sandercokart.github.io/browser-deck/zen-deck/organise#folders) _(Enhanced)_: Folders inside folders, as in Zen.
  - [Several tabs at once](https://sandercokart.github.io/browser-deck/zen-deck/organise#several-tabs-at-once) _(Enhanced)_: Pick with `Ctrl`- or `Shift`-click, then act on all of them.
    - Copy all links · Close · Pin · Duplicate · Move to a folder · Bookmark
  - [Reuse an open tab](https://sandercokart.github.io/browser-deck/zen-deck/organise#reuse-an-open-tab) _(Enhanced)_: A link from Slack or your mail opens the tab you already have, not a copy.
- **Act on many tabs**
  - [Commands](https://sandercokart.github.io/browser-deck/zen-deck/filters-and-commands#commands): `>close * search` closes every match. You see which tabs before you run it.
    - `>close` `>delete` `>open` `>reload` · `>group` `>space` `>dedupe` · `>todo` `>done` `>timer` `>alarm` · `>fold` `>unfold` `>clear-todos`
  - [Quick actions](https://sandercokart.github.io/browser-deck/zen-deck/mark-tabs#quick-actions): Choose the buttons on each row, and make your own.
    - A timer of a set length · A tag or a colour · Duplicate or close · Your own name and icon
  - [Copy link](https://sandercokart.github.io/browser-deck/zen-deck/mark-tabs#quick-actions): One click on a row.
- **Remember why it is open**
  - [Your own names](https://sandercokart.github.io/browser-deck/zen-deck/mark-tabs#names): `Alt+R` renames a tab, and the search finds it by that name.
  - [Timers](https://sandercokart.github.io/browser-deck/zen-deck/todos-and-timers#timers) _(Enhanced)_: Written the way you say it.
    - `45m`, `friday at 5pm` · Repeating: `every weekday at 9am` · A notification that opens the tab · Without a tab: `>alarm stretch in 20m`
  - [Todos](https://sandercokart.github.io/browser-deck/zen-deck/todos-and-timers#todos) _(Pro)_: Mark a tab, or type one: `@call Sam in 20m`.
  - [Status colours](https://sandercokart.github.io/browser-deck/zen-deck/mark-tabs#colours) _(Pro)_: Red, orange or green. You decide what they mean.
  - [Tags](https://sandercokart.github.io/browser-deck/zen-deck/mark-tabs#tags) _(Dev)_: Your own coloured tags on issues and requests.
- **Make it yours**
  - [Complexity slider](https://sandercokart.github.io/browser-deck/zen-deck/settings#complexity): Four presets, and a switch for every feature.
  - [Setup](https://sandercokart.github.io/browser-deck/zen-deck/install#set-it-up): Eight short steps to make it yours, with a preview of every choice.
  - [Tutorial](https://sandercokart.github.io/browser-deck/zen-deck/settings#tutorial): A tour of what you have turned on, where you try things yourself.
  - [Look](https://sandercokart.github.io/browser-deck/zen-deck/settings#look): Shape it until it fits.
    - Light, dark or system · Your own colours · Transparency · Font size and density · Gaps · Opening animation
  - [Sound](https://sandercokart.github.io/browser-deck/zen-deck/settings#sound): Clicks and chimes like a real device, or silence.
  - [Export and import](https://sandercokart.github.io/browser-deck/zen-deck/settings#move-to-another-computer-or-account): Settings, tags and todos in one file, for another account or as a backup.
  - [Settings sync](https://sandercokart.github.io/browser-deck/zen-deck/settings#sync-your-settings): The same settings, tags and space themes in every Zen with your account. Off until you turn it on.
- **For development**
  - [Host overrides](https://sandercokart.github.io/browser-deck/zen-deck/host-overrides) _(Dev)_: Send a hostname to another server, for one tab or for all. No helper, nothing decrypted.
  - [AI agents (MCP)](https://sandercokart.github.io/browser-deck/zen-deck/ai-agents) _(Dev)_: 23 tools for Claude, Cursor and others. Off until you turn it on.

<!-- features:end -->

## Install

Zen Deck works in Zen Browser only. It cannot be on Mozilla's add-on site,
because it uses parts of Zen that ordinary add-ons may not touch. So you change
two settings in Zen once, and then install a file.

1. Download `zen-deck-vX.Y.Z-firefox.zip` from the
   [latest release](https://github.com/SanderCokart/browser-deck/releases/latest).
2. Open `about:config` in Zen and set:

   | Setting                          | Value   | Why                                                    |
   | :------------------------------- | :------ | :----------------------------------------------------- |
   | `extensions.experiments.enabled` | `true`  | Lets Zen Deck work with Zen's spaces, folders and pins |
   | `xpinstall.signatures.required`  | `false` | Lets Zen install a file that Mozilla has not signed    |

   Both apply to every add-on, not only this one. Read
   [what that means](https://sandercokart.github.io/browser-deck/zen-deck/privacy-and-security#the-two-settings-in-aboutconfig)
   if you are not sure.

3. Restart Zen.
4. Open `about:addons`, click the gear, choose **Install Add-on From File…** and
   pick the zip.

Now press `Alt+F`.

| Press   | To                                                               |
| :------ | :--------------------------------------------------------------- |
| `Alt+F` | Open the search                                                  |
| `Alt+T` | Set a timer on the current tab                                   |
| `Alt+R` | Name the current tab. Issues and pull requests are named for you |

Change them in `about:addons` → gear → **Manage Extension Shortcuts**.

### Update

Zen Deck looks for a new version every few hours. When there is one, a notice
appears at the bottom of the search. Click it and choose **Install now**. Your
settings are kept, and nothing is installed until you click.

On 5.6.0 or older? Install the latest version by hand once, with the steps
above. This project moved to a new address, which those versions do not know.

## Is it safe?

Zen Deck has more access to your browser than an ordinary add-on, so it is fair
to ask. In short:

- **Your data stays on your computer.** There is no account, no analytics and no
  server of ours.
- **It uses its extra access for four things:** Zen's tabs and spaces, host
  overrides, a backup file of your settings, and its own updates.
- **It reads the text of GitHub and GitLab issue pages only**, to name those tabs
  and show their labels.
- **It goes online by itself only to ask GitHub for a new version.** Other
  connections start with something you do, such as a web search.
- **You can check it.** All the code is here, and you can
  [build it yourself](CONTRIBUTING.md#build-it).

[Everything it can reach and every connection, explained](https://sandercokart.github.io/browser-deck/zen-deck/privacy-and-security),
including the risk of the two settings above.

## More

- [Documentation](https://sandercokart.github.io/browser-deck/zen-deck/) · [Questions](https://sandercokart.github.io/browser-deck/zen-deck/questions) · [Release notes](https://sandercokart.github.io/browser-deck/zen-deck/releases) · [Host overrides](https://sandercokart.github.io/browser-deck/zen-deck/host-overrides) · [AI agents (MCP)](https://sandercokart.github.io/browser-deck/zen-deck/ai-agents)
- [Contributing](CONTRIBUTING.md): build, test and release. [Architecture](architecture.md): how it works inside
- [Chrome Deck](../chrome-deck/README.md), its twin for Chrome. Together they are [Browser Deck](../../README.md)

## Credits and license

Zen Deck stands on the work of two people:

- **Anton Dobrovinskiy** made
  [Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search), which
  Zen Deck is a fork of. The git history here was rewritten.
- **Shu Ding** made [SPEC-01](https://github.com/shuding/spec-01), the design
  behind the look and the sounds ([demo](https://spec-01.vercel.app)).

[MIT license](LICENSE). Anton Dobrovinskiy keeps the copyright on the original
work.

If Zen Deck is useful to you, you can
[buy me a coffee](https://buymeacoffee.com/sandercokart).
