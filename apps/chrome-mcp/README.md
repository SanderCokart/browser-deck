# AI agents for Chrome Deck (MCP)

[← Chrome Deck](../chrome-deck/README.md)

Let Claude, Cursor or another MCP client work with your tabs: find, open, move
and tidy them, and set timers, todos, colours and tags. It reaches every tab in
Chrome Deck, loaded or not.

It is off until you turn it on, and takes about five minutes to set up. Chrome
shows Chrome Deck as **TabDeck**; it is the same extension.

## Is it safe?

- **It stays on your computer.** The server listens on `127.0.0.1` only, so
  other computers cannot reach it.
- **It only talks to Chrome Deck.** The server knows the extension by its id, which
  Chrome itself passes on. Web pages and other extensions are refused.
- **It does not protect you from programs on your own computer.** While the option is
  on, a program that runs as you could pose as the server.
- **You can stop it at any time.** Turn the option off and the extension disconnects.
- **An agent can do real damage to your tab list.** It sees the titles and
  addresses of all your tabs, and can close and delete them. It cannot read what
  is on a page. Connect only clients you trust, and note that what they see goes
  to the AI service behind them.

```
MCP client ──stdio──▶ chrome-deck-mcp ◀──WebSocket (127.0.0.1:47653)── Chrome Deck ──▶ Chrome
```

Host overrides are not available to agents. Using Zen as well?
[Zen Deck has its own server](../zen-deck/mcp/README.md) on another port, so one
agent can use both.

## Install

You need the Chrome Deck extension (from the same release as this server)
and [Node.js](https://nodejs.org) 20 or newer.

### 1. Turn it on in Chrome Deck

Open Chrome Deck's settings and tick **AI agents (MCP) → Let a local MCP server
control Chrome**. It is part of the Dev preset. There is nothing to copy.

### 2. Get the server

Click **Download MCP server** in the same place. That always fetches the version
that belongs to your Chrome Deck. Move `chrome-deck-mcp.mjs` to a folder where it
can stay, because your MCP client will start it from there. The steps below use a
folder named `.chrome-deck` in your home folder.

<details>
<summary>Or download it from a terminal</summary>

Replace `1.1.0` with your version of Chrome Deck. You find it on the extension's
card in `chrome://extensions`.

macOS or Linux:

```bash
VERSION=1.1.0
mkdir -p ~/.chrome-deck && curl -fL -o ~/.chrome-deck/chrome-deck-mcp.mjs "https://github.com/SanderCokart/browser-deck/releases/download/chrome-deck@$VERSION/chrome-deck-mcp.mjs"
```

Windows (PowerShell):

```powershell
$version = "1.1.0"
New-Item -ItemType Directory -Force "$HOME\.chrome-deck" | Out-Null
Invoke-WebRequest "https://github.com/SanderCokart/browser-deck/releases/download/chrome-deck@$version/chrome-deck-mcp.mjs" -OutFile "$HOME\.chrome-deck\chrome-deck-mcp.mjs"
```

</details>

Check that it runs. It prints its version. Replace `<home>` with your home
folder, such as `/Users/you` or `C:/Users/you`:

```bash
node <home>/.chrome-deck/chrome-deck-mcp.mjs --version
```

### 3. Register the server with your MCP client

Use the absolute path to the file.

**Claude Code**

```bash
claude mcp add chrome-deck -- node <home>/.chrome-deck/chrome-deck-mcp.mjs
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`~/.cursor/mcp.json` or a project’s `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "chrome-deck": {
      "command": "node",
      "args": ["<home>/.chrome-deck/chrome-deck-mcp.mjs"]
    }
  }
}
```

Chrome Deck's settings page can also copy this fragment for you, or add the server to Cursor with one click (**Add to Cursor**), then replace the path placeholder with where you saved the file.

Desktop apps don't always see the `PATH` from your shell, especially with version managers such as nvm, mise or fnm. If the client says it cannot find `node`, set `command` to Node's full path (`which node` on macOS/Linux, `where.exe node` on Windows).

### 4. Check the connection

Ask the agent to call `chrome_status`. Within a few seconds of the client starting the server it should report `"connected": true`. The extension dials in from its offscreen document and looks for a server every second while none is listening. The first tool calls wait up to 8 seconds for it. If it isn't connected, the `problem` field says why: no connection yet, an extension with another id, a server from another release holding the port, or a version mismatch.

Turning the option off in the settings disconnects every client, and the extension stops connecting.

### Updating

Update the extension and the server together: install the new Chrome Deck release, download the server again (step 2) and restart your MCP client. When they come from different releases and the bridge protocol has changed, `chrome_status` reports a version mismatch rather than failing silently.

## Remote agents over SSH

Use this when the agent runs on another machine, such as a Linux server, and Chrome runs on your own computer. The bridge always connects to `127.0.0.1:47653` on the machine where Chrome runs, so an SSH tunnel carries that port from your computer to the server:

```
Server:    Claude / Cursor ─▶ chrome-deck-mcp ◀─ 127.0.0.1:47653 ─┐
                                                                     │  SSH tunnel
Your PC:   Chrome Deck extension ─▶ 127.0.0.1:47653 ────────────────┘
```

The bridge stays on loopback at both ends, so nothing on the network can reach it directly.

### Requirements

- Chrome, the extension and the bridge (step 1 above) are on your computer.
- The server has `chrome-deck-mcp.mjs` (step 2) and its client is registered (step 3). Use the server's paths, not your computer's.
- You can log in to the server with an SSH key and no password prompt. Background tunnels can't answer a prompt, so set up key-based login first.

### 1. Set up the tunnel

Add a host entry to `~/.ssh/config` on your computer (`%USERPROFILE%\.ssh\config` on Windows). Replace the placeholders with your server's address and login name:

```
Host chrome-bridge
    HostName <server>
    User <user>
    LocalForward 47653 127.0.0.1:47653
    ExitOnForwardFailure yes
    ServerAliveInterval 30
```

Run the tunnel once in a terminal. The first time, ssh asks you to accept the server's host key:

```bash
ssh -N chrome-bridge
```

The command stays in the foreground and prints nothing while the tunnel is open. Leave it running, or stop it with Ctrl+C. `ExitOnForwardFailure` makes ssh exit with an error when port 47653 is already in use, instead of quietly opening a session without the forward.

Once the tunnel is up, Chrome Deck connects by itself. The extension retries every few seconds, slowing to once a minute while nothing answers.

### 2. Keep the tunnel running

Running `ssh -N chrome-bridge` by hand works only while the terminal stays open. These steps start it at login and restart it if the connection drops.

**Windows.** Run this in PowerShell once. It registers a task that starts the tunnel at logon and restarts it every minute if ssh exits. It uses the OpenSSH client that ships with Windows 10 and 11; if `ssh.exe` isn't there, install the "OpenSSH Client" optional feature.

```powershell
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"& 'C:\Windows\System32\OpenSSH\ssh.exe' -N -o BatchMode=yes chrome-bridge`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Chrome MCP SSH Tunnel' -Action $action -Trigger $trigger -Settings $settings -Description 'Forwards the Chrome Deck MCP bridge port to the server.'
Start-ScheduledTask -TaskName 'Chrome MCP SSH Tunnel'
```

To remove it: `Unregister-ScheduledTask -TaskName 'Chrome MCP SSH Tunnel' -Confirm:$false`.

**macOS.** Find the path to ssh with `which ssh`, then save this as `~/Library/LaunchAgents/com.chrome-deck.tunnel.plist`. Replace `/usr/bin/ssh` if `which` printed something else.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.chrome-deck.tunnel</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/ssh</string>
    <string>-N</string>
    <string>chrome-bridge</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
```

Load it with `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.chrome-deck.tunnel.plist`.
To stop it, run `launchctl bootout gui/$(id -u)/com.chrome-deck.tunnel`. If your key has a passphrase, add `AddKeysToAgent yes` and `UseKeychain yes` to the `chrome-bridge` host entry, and run `ssh-add` once so the key is in the keychain.

**Linux.** Find the path to ssh with `which ssh`. Then save this as
`~/.config/systemd/user/chrome-bridge-tunnel.service`, replacing the ssh path if needed:

```ini
[Unit]
Description=SSH tunnel for the Chrome Deck MCP bridge
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/ssh -N chrome-bridge
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```

Enable it with `systemctl --user daemon-reload` and then `systemctl --user enable --now chrome-bridge-tunnel.service`.
Run `loginctl enable-linger $USER` once if the tunnel should start at boot, before anyone logs in.
systemd can't answer a passphrase prompt, so the key must work without one, or be loaded into an
ssh-agent that the service can reach.

### 3. Register the server on the remote machine

On the server, follow [Register the server with your MCP client](#3-register-the-server-with-your-mcp-client) with the server's own path to `chrome-deck-mcp.mjs`. The client on the server starts the server itself, and the server connects to the bridge through the tunnel. You don't run the server on your computer.

### 4. Check the connection

With the tunnel up and Chrome open, ask the agent on the server to call `chrome_status`. It should report `"connected": true`. The server's own bridge listens on its loopback port, so `bridge: listening` is normal. If it reports `"has not connected"`, check the tunnel first: the ssh session should be running, and the port is free on your computer.

Anyone who can log in to the server can reach the bridge port, and could drive your Chrome while the tunnel is up. Only use the tunnel on a server where you trust everyone with an account.

## Tools

| Tool                                     | What it does                                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `chrome_status`                          | Whether Chrome Deck is connected; if not, why (see [Troubleshooting](#troubleshooting))                                          |
| `chrome_list_tabs`                       | Totals per space and folder, then tabs (Deck IDs live here; loaded and unloaded alike)                                           |
| `chrome_list_folders`                    | Folders, including empty ones, with space, section and path                                                                      |
| `chrome_apply_patch`                     | Create, rename and move spaces, folders and tabs as a tree; `dryRun` returns the plan                                            |
| `chrome_open_tab`                        | Open a URL in a new tab and show it; only `url` is needed                                                                        |
| `chrome_activate_tab`                    | Focus a tab (loads it first if unloaded, switches space/window if needed)                                                        |
| `chrome_close_tab`                       | Delete tabs entirely (`deckTabIds`); pins and essentials included                                                                |
| `chrome_unload_tab`                      | Unload tabs; the Deck row stays, keeping name, timers and todos                                                                  |
| `chrome_delete_folder`                   | Delete folders **and everything in them** (`folderIds`)                                                                          |
| `chrome_delete_space`                    | Delete spaces and the tabs in them (essentials kept); cannot delete the last space                                               |
| `chrome_get_space_icon`                  | A space's icon, with its drawing where another browser needs it                                                                  |
| `chrome_set_space_icon`                  | Set a space's icon: an emoji, a [Lucide](https://lucide.dev/icons) name, or an icon copied from the other Deck; empty removes it |
| `chrome_move_tab`                        | Place a tab or folder (`id`) right after another (`targetId`) in the same space section or folder                                |
| `chrome_get_pinned_url`                  | Stored restore URL of a pinned or essential tab, plus the page currently open there                                              |
| `chrome_set_pinned_url`                  | Set that stored URL (`deckTabId` + http(s) `url`); does not navigate the tab                                                     |
| `chrome_replace_pinned_url_with_current` | Store the page the tab shows now as its restore URL                                                                              |
| `chrome_list_timers`                     | Running tab timers with the tab, its label and when it ends                                                                      |
| `chrome_set_timer`                       | Set a timer (`deckTabIds` + `when`, such as `45m` or `every 25 minutes`); omit `when` to clear                                   |
| `chrome_list_todos`                      | Tabs marked as todo, with title, URL and where they sit                                                                          |
| `chrome_set_todo`                        | Mark tabs as todo, or `"done"` to clear them                                                                                     |
| `chrome_list_custom_todos`               | Tabless todos (title, timer, status)                                                                                             |
| `chrome_add_custom_todo`                 | Create a tabless todo (`title`, optional `when` like `20m` or `every weekday at 9am`)                                            |
| `chrome_delete_custom_todo`              | Delete tabless todos by `ids` from `chrome_list_custom_todos`                                                                    |
| `chrome_set_color`                       | Traffic light: `red`, `orange`, `green`, or `none` to clear                                                                      |
| `chrome_list_tags`                       | Tag definitions (id, name, color) configured in Chrome Deck settings                                                             |
| `chrome_set_tags`                        | Replace the tags on tabs with the given tag IDs (`[]` clears)                                                                    |
| `chrome_detect_forge_tabs`               | Label every loaded GitHub and GitLab tab (issue, PR or MR number and title); `dryRun` previews it                                |

Tool results are JSON. Tab lists leave out favicons, which are large data URLs an agent has no use for.

### Examples

**How many tabs are open, without listing them.** `chrome_list_tabs` with `{ "fields": "counts" }`:

```json
{
  "totalTabs": 42,
  "essentialTabs": 3,
  "tabsBySpace": [
    {
      "spaceId": "3f2a…",
      "spaceName": "General",
      "active": true,
      "tabCount": 30,
      "folders": [{ "folderId": "1712…", "folderName": "Google", "path": "Google", "tabCount": 3 }]
    },
    { "spaceId": "9c41…", "spaceName": "Work", "tabCount": 9, "folders": [] }
  ]
}
```

**Every tab in one call.** `{ "groupBy": "none", "fields": "titles" }` returns a flat `tabs` list keyed by `deckId`. There is no paging: one call always includes every matching tab.

`chrome_list_tabs` options:

| Option     | Values                                                   | Default       |
| ---------- | -------------------------------------------------------- | ------------- |
| `fields`   | `counts`, `titles`, `titles_urls`, `full`                | `titles_urls` |
| `groupBy`  | `space`, `folder` (space, then folder), or `none` (flat) | `space`       |
| `spaceId`  | only this space                                          |               |
| `folderId` | only this folder                                         |               |

Essential tabs are shared by every space, so they never appear under a space. They are listed under `essentials`, marked `"global": true`, and have `"spaceId": null`. Unloaded tabs carry `"unloaded": true` and `chromeTabId: null`. A tab with a traffic-light color includes `"color": "red"` (or `orange` / `green`). Rename a tab with `chrome_apply_patch` (`type: "tab"`, `id`, `name`).

**Edit a pinned tab's restore URL.** `chrome_get_pinned_url` with `{ "deckTabId": "…" }` returns `url` (what the tab restores to) and `currentUrl` (the page open now). `chrome_set_pinned_url` changes the stored URL without navigating. `chrome_replace_pinned_url_with_current` stores the page open now (with its title and icon).

**Color tabs red, orange or green.** `chrome_set_color` with `{ "deckTabIds": ["…"], "color": "green" }`. `"color": "none"` clears it. Color also shows on `chrome_list_tabs`.

Deck IDs are stable across reloads and restarts — that is the point of Deck-owned state. Chrome tab IDs (`chromeTabId` in `full` mode) are informational only and change across sessions; always address tabs by `deckId`.

**A nested layout in one call.** `chrome_apply_patch` with a space whose children inherit its id:

```json
{
  "nodes": [
    {
      "type": "space",
      "name": "Client",
      "children": [
        {
          "type": "folder",
          "name": "Docs",
          "children": [{ "type": "tab", "name": "Drive", "url": "https://drive.google.com/" }]
        }
      ]
    }
  ]
}
```

Each node in the result is `created`, `patched`, `moved` or `failed`, with the resolved id. `dryRun: true` returns that plan without changing Chrome. Nested children do not need `spaceId` or `folderId`. New tabs need a `url`; at the root, without a `spaceId`, they land in the current space. Patching an existing tab does not change its URL.

## Behaviour worth knowing

- **Folders nest, five deep at most, and have a section each.** Everything in a folder takes its section: in a pinned folder tabs are pins, in a normal one normal tabs. Tabs and folders share one order, and `chrome_apply_patch` keeps the order of `children`.
- **Deleting a folder deletes the folders and tabs in it**, loaded ones included. `chrome_delete_folder` is destructive in a way Zen Deck's empty-only delete is not.
- **Closing and unloading are different.** `chrome_close_tab` removes Deck rows entirely. `chrome_unload_tab` keeps the row (the Chrome Deck equivalent of Zen Deck's close on a pin, for every kind).
- **`chrome_apply_patch` creates when a node has no `id`**, so repeating a create-heavy tree will duplicate unless you pass the ids back. It does not close or delete.
- **Essential tabs** are marked with `"essential": true` on a tab node (and cleared with `false`). Patch clears essential before a move, then sets it last.
- **Reordering stays within a section.** `chrome_move_tab` moves a tab or a folder within one space section or folder; move across sections with `chrome_apply_patch` (`pinned`, `folderId`) instead.
- **Several sessions share one connection.** Only one process can listen on port 47653, so the first server owns the connection and servers started later, for example by another Claude or Cursor window, pass their calls through it. When the owner closes, another one takes over within about a second; a call that was running at that moment fails and says so. Sharing needs servers from the same release. Two Chrome profiles with Chrome Deck cannot both connect: the first one stays, the other waits. `CHROME_BRIDGE_PORT` changes the server's port for testing only; the extension always connects to 47653.
- **The socket lives in an offscreen document.** The MV3 worker sleeps, so Chrome Deck holds the WebSocket in its offscreen page and wakes the worker per command. If Chrome closes the offscreen document, a one-minute keepalive alarm recreates it and reconnects.

## Troubleshooting

`chrome_status` reports `connected`, the bridge state, this server's `pid` and `version`, and, when something is wrong, a `problem` that says what to do:

| `bridge` or `problem`                                 | Meaning and fix                                                                                                                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `held`: "held by another chrome-deck MCP server"      | Another MCP client runs a server from a different release, which cannot share (`portHolder` has its process ID). Update it or restart that client.                                   |
| `shared`                                              | Not a problem: this server works through the one in `sharedThrough`.                                                                                                                 |
| `transient`: "briefly unavailable"                    | The port was released moments ago, for example a connection in TIME_WAIT. It retries every second.                                                                                   |
| `other-program`                                       | Something else is using port 47653. Stop that program.                                                                                                                               |
| "has not connected since this server started"         | Chrome isn't open, the installed extension has no bridge, or "AI agents (MCP)" is off in the Dev preset settings.                                                                    |
| "an extension with another id tried to connect"       | That copy of Chrome Deck was not built with its fixed id. Install it from the Chrome Web Store or the GitHub release.                                                                |
| "Version mismatch"                                    | The extension and the server come from different releases. Install both from the same one.                                                                                           |
| "Chrome Deck disconnected at …"                       | Chrome closed or restarted; it reconnects within a few seconds once it is open.                                                                                                      |
| SSH: `bind [127.0.0.1]:47653: Address already in use` | Your computer already runs a chrome-deck server on port 47653. Quit the MCP client that started it, or run the tunnel again (see [Remote agents over SSH](#remote-agents-over-ssh)). |

## Development

- Releases attach `.output/chrome-deck-mcp.mjs` next to the extension zip (see `apps/chrome-deck/scripts/release.mjs`); `scripts/build.mjs` stamps the package version into it.
- `pnpm build` at the repo root, or `pnpm --filter chrome-mcp build` here, bundles the server to `.output/chrome-deck-mcp.mjs`. Point your client at that path.
- `src/server.ts` is the entry point, `src/tools.ts` defines the tools, and `src/bridge.ts` names what is Chrome Deck's own. The WebSocket side, which both Decks use, is `packages/mcp-bridge`.
- The wire protocol shared with the extension lives in `@browser-deck/deck/shared/messaging/chrome-bridge-protocol`. The extension side is `apps/chrome-deck/features/bridge/` (offscreen WebSocket client plus Deck-state command handlers).
- To add an operation: add a command to `chromeBridgeCommandSchema`, handle it in `chrome-bridge-commands.ts`, then register a tool in `src/tools.ts`.
- End-to-end check against the real extension: `pnpm --filter chrome-deck verify:mcp` builds both, loads Chrome Deck unpacked in Chromium, turns the bridge on, and drives representative tools over stdio.

Credits: fork of [Anton Dobrovinskiy's Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search)
(MIT), through Zen Deck. UI kit and sounds: [Shu Ding's SPEC-01](https://github.com/shuding/spec-01).
