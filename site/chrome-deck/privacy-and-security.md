# Privacy and security

Chrome Deck can see all your tabs. This page says what it does with that, what
it never does, and how to check.

> Chrome shows Chrome Deck as **TabDeck for Google Chrome™**. It is the same
> extension.

## In short

- Your tabs, names, todos and settings stay in this browser, on your computer, unless
  you export them or turn on sync for your settings.
- There is no account, no analytics, no tracking and no server of ours.
- Sync, host overrides and AI agents are off until you turn them on.
- The code is open, so you can check all of this.

## What it keeps

| What                                                        | Where                     | Until                                                                |
| :---------------------------------------------------------- | :------------------------ | :------------------------------------------------------------------- |
| Tabs, spaces, folders, names, todos, timers, tags, settings | The extension's storage   | You delete them, wipe the extension's data in Settings, or remove it |
| A picture of a tab, shown while its page is not loaded      | Temporary session storage | The tab is gone, or the browser closes                               |

## When it goes online

| When                                                                  | What is sent, and where                                                                               |
| :-------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| You open a pull or merge request that does not show its target branch | A question about that request, to GitHub's API or to your GitLab site                                 |
| You search the web from the search                                    | Your words, to the search engine you chose                                                            |
| You click **Download MCP server**                                     | A normal download from this project's GitHub releases                                                 |
| A list shows a site's icon                                            | A request for that icon's address, when Chrome does not have it stored                                |
| You turn on a [host override](./host-overrides)                       | Requests for the hostnames you listed go to the IP you chose                                          |
| You turn on [sync](./settings#sync-your-settings)                     | Your display settings, quick actions and tags go to your own Google account, through Chrome's sync    |
| You turn on [AI agents](./ai-agents)                                  | Tab data goes to a program on your own computer. What the AI client does with it is up to that client |

None of it goes to the developer.

## Why it asks for so much

When you install it, Chrome warns that it can "read and change all your data on
all websites". That is Chrome's standard text for access to every site. Here is
every permission and what it is for.

**Your tabs and pages**

| Permission               | Why                                                                                                                                                                                  |
| :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All sites (`<all_urls>`) | To show the search over any page, to take the picture of a tab it unloads, and to read the title, description, labels and target branch of GitHub and GitLab issue and request pages |
| `tabs`                   | To list, open, move and close your tabs, and to search their titles and addresses                                                                                                    |
| `scripting`, `activeTab` | To put the search, and the box that asks for a new name, on the page you are on. While the host override editor is open, also to list the hostnames that page contacted              |
| `sidePanel`              | To show the side panel                                                                                                                                                               |
| `favicon`                | To show the icons of unloaded tabs from Chrome's own cache                                                                                                                           |
| `tabGroups`              | To read the names of Chrome tab groups you still have. Chrome Deck's own folders do not use it                                                                                       |
| `webNavigation`          | For **Reuse tab**: to see that a link opened the new tab. Nothing about it is kept                                                                                                   |

**Features you use yourself**

| Permission                | Why                                                                              |
| :------------------------ | :------------------------------------------------------------------------------- |
| `storage`                 | To keep your tabs and settings, and to sync settings if you turn that on         |
| `alarms`, `notifications` | For timers                                                                       |
| `bookmarks`               | For **Bookmark**. It looks in the bookmarks bar only to find the folder you name |
| `clipboardWrite`          | For **Copy link**. It can write to the clipboard, not read it                    |
| `contextMenus`            | To add **Open TabDeck side panel** to the right-click menu                       |
| `offscreen`               | To play sounds, and to hold the connection for AI agents while that is on        |

**Host overrides only**

| Permission                            | Why                                                                                                  |
| :------------------------------------ | :--------------------------------------------------------------------------------------------------- |
| `proxy`                               | To send the hostnames you listed to your IP. Chrome's proxy setting changes only while a route is on |
| `declarativeNetRequestWithHostAccess` | To mark the requests of a single tab, so the helper knows which tab they are from                    |
| `nativeMessaging` (optional)          | To talk to the helper program. Chrome asks for it when you set that up, not before                   |

## Installing from GitHub

**Developer mode** and **Load unpacked** sound risky, so here is what they do.
Load unpacked runs an extension from a folder on your computer. Google has not
reviewed it, and Chrome does not update it. So it comes down to whether you
trust the folder:

- Download only from this project's
  [releases page](https://github.com/SanderCokart/browser-deck/releases).
- Or [build it yourself](https://github.com/SanderCokart/browser-deck/blob/main/apps/chrome-deck/CONTRIBUTING.md#build-it) and load your own copy.
- Keep the folder somewhere other people and programs do not write to. Whoever
  can change its files can change the extension.

All code is inside the package. It loads no code from the internet.

## AI agents

The connection for AI agents is off by default. When you turn it on:

- It listens on your own computer only (`127.0.0.1`), never on the network.
- The server accepts only Chrome Deck, by its extension id. Web pages and other
  extensions are refused.
- It does not protect you from programs on your own computer: while it is on, one
  that runs as you could pose as the server.
- Turning the option off disconnects everything.

An agent you connect can see the titles and addresses of all your tabs, and can
close and delete them. Connect only clients you trust. The
[setup guide](./ai-agents) lists every tool.

## Host overrides

This is the most sensitive feature, and most people never need it. For
`https://` and for single tabs it uses a separate program on your computer. For a
single tab, that program can read the traffic of the hostnames you list,
passwords included. It never saves or logs any of it.

**[Host overrides](./host-overrides)** shows every file it installs, exactly
what it can see, how to check it, and how to remove it. Removing the extension
does not remove that program.

## Found a problem?

[Open an issue](https://github.com/SanderCokart/browser-deck/issues). For
something that others could abuse, leave out the details and ask for a private
way to share them.

The formal text is the
[privacy policy](https://sandercokart.github.io/browser-deck/privacy/).
