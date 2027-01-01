# Privacy and security

Zen Deck can see your tabs and reaches deeper into the browser than an ordinary
add-on. This page says why, what it does with that, and how to check.

## In short

- Your tabs, names, todos and settings stay on your computer, unless you export them or
  turn on sync for your settings.
- There is no account, no analytics, no tracking and no server of ours.
- By itself, it goes online for one thing: asking GitHub for a new version.
- Sync, host overrides and AI agents are off until you turn them on.
- The code is open, so you can check all of this.

## The two settings in about:config

You change two settings before you install Zen Deck. They matter, because **they
apply to every add-on in Zen, not only to this one.**

**`extensions.experiments.enabled` = `true`** lets add-ons use the browser's
inside. Zen's spaces, folders and essentials can only be reached that way. An
add-on that uses this can do anything the browser can do, so install only
add-ons whose source you trust.

**`xpinstall.signatures.required` = `false`** lets Zen install add-ons that
Mozilla has not signed. Mozilla does not sign add-ons that use the setting
above, so Zen Deck cannot get a signature. With this check off, Zen no longer
blocks an unsigned or altered add-on. So from now on:

- Install add-ons from Mozilla's site, or from a source you know.
- Refuse any website that offers you an add-on file you did not go looking for.

Zen Deck needs both to keep working. If you remove it, set them back: `false`
for the first, `true` for the second.

## What it does with that access

It has four parts that run inside the browser. Each is one readable file in
[`public/experiment`](https://github.com/SanderCokart/browser-deck/tree/main/apps/zen-deck/public/experiment):

| Part        | What it does                                                                                                         |
| :---------- | :------------------------------------------------------------------------------------------------------------------- |
| `zenTabs`   | Reads and changes Zen's tabs, spaces, folders and icons, and shows the search over the window                        |
| `zenHosts`  | Runs [host overrides](#host-overrides) on your own computer                                                          |
| `zenBackup` | Keeps one backup file of your settings in your Zen profile                                                           |
| `zenUpdate` | Installs an update when you click **Install now**. It accepts only this project's GitHub releases, and only Zen Deck |

It also has access to all sites. It uses that to notice clicks on links that open
a new tab (for **Reuse tab**), to send the hostnames you list to another server,
and to read the title, description, labels and branch of GitHub and GitLab issue
and request pages.

It can use your bookmarks, for **Bookmark** in the tab menu. It looks at the bookmarks
toolbar only to find the folder you name.

## When it goes online

| When                                              | What is sent, and where                                                                                        |
| :------------------------------------------------ | :------------------------------------------------------------------------------------------------------------- |
| Zen starts, and every 6 hours after               | A request to GitHub for this project's list of releases. Nothing about you or your tabs is in it               |
| You click **Install now**                         | A download from this project's GitHub releases                                                                 |
| You search the web from the search                | Your words, to the search engine you chose                                                                     |
| You click **Download MCP server**                 | A download from this project's GitHub releases                                                                 |
| You turn on a host override                       | Requests for the hostnames you listed go to the IP you chose                                                   |
| You turn on [sync](./settings#sync-your-settings) | Your display settings, quick actions, tags and space themes go to your own Mozilla account, through Zen's sync |
| You turn on [AI agents](./ai-agents)              | Tab data goes to a program on your own computer. What the AI client does with it is up to that client          |

None of it goes to the developer.

## What it keeps on your computer

| What                                          | Where                                                                                                     |
| :-------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| Settings, tags, todos and names of essentials | The add-on's storage                                                                                      |
| Timers, colours and tags of a tab             | With that tab, in your browser session                                                                    |
| A backup of your settings                     | `zen-deck-settings.json` in your Zen profile folder                                                       |
| Connection errors of host overrides           | `zen-deck-hosts.log` in your system's temporary folder. It holds IP addresses and errors, no page content |

## Updates

Zen Deck is not on Mozilla's add-on site, so it updates itself from GitHub. It
checks that the download comes from this project, is really Zen Deck, and is the
version it promised. It installs nothing until you click.

This means you trust this GitHub project, with every update as much as with the
first install. If you would rather not, [build it
yourself](https://github.com/SanderCokart/browser-deck/blob/main/apps/zen-deck/CONTRIBUTING.md#build-it) and ignore the notice.

## Host overrides

Zen tells an add-on which tab a request comes from. So Zen Deck can pass just the
requests you chose through a small relay inside Zen, which connects them to your
IP.

- **HTTPS stays encrypted** between the page and the server. Zen Deck does not
  decrypt it, and the server still has to show a valid certificate for the
  hostname.
- **The relay listens on your own computer only** (`127.0.0.1`), and connects only
  to the IP you entered.
- **Nothing is installed.** There is no helper program, registry key or
  certificate. (Chrome does not allow this, which is why [Chrome Deck needs a
  helper](/chrome-deck/host-overrides).)

## AI agents

The connection for AI agents is off by default. When you turn it on:

- It works on your own computer only (`127.0.0.1`), never on the network.
- Web pages are refused. Only an extension or a program on your own computer can
  reach it.
- It does not protect you from what you install: while it is on, a program that
  runs as you could pose as the server, and another extension could pose as Zen
  Deck.
- Turning the option off disconnects everything.

An agent you connect can see the titles and addresses of all your tabs, and can
close and delete them. Connect only clients you trust. The
[setup guide](./ai-agents) lists every tool.

## Removing it completely

1. In Zen Deck's Settings, under **Data**, click **Wipe extension data**. This
   also deletes the backup file, which removing the add-on alone does not do.
2. Remove Zen Deck in `about:addons`.
3. Set the [two settings](#the-two-settings-in-aboutconfig) back in
   `about:config`.
4. Used host overrides? Delete `zen-deck-hosts.log` from your temporary folder,
   if it is there.

Your tabs, spaces and folders stay in Zen.

## Found a problem?

[Open an issue](https://github.com/SanderCokart/browser-deck/issues). For
something that others could abuse, leave out the details and ask for a private
way to share them.
