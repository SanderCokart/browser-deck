# AI agents for Zen Deck (MCP)

[← Zen Deck](../README.md)

Let Claude, Cursor or another MCP client work with your tabs: find, open, move
and tidy them, and set timers, todos and colours. It reaches every space.

It is off until you turn it on, and takes about five minutes to set up.

## Is it safe?

- **It stays on your computer.** The server listens on `127.0.0.1` only, so
  other computers cannot reach it.
- **Web pages are refused.** Only an extension or a program on your own computer can
  reach the server.
- **It does not protect you from what you install.** While the option is on, a program
  that runs as you could pose as the server, and another extension could pose as Zen
  Deck: Firefox does not tell the server which extension connects.
- **You can stop it at any time.** Turn the option off and the extension disconnects.
- **An agent can do real damage to your tab list.** It sees the titles and
  addresses of all your tabs, can close and delete them, and can set a tab's host
  overrides. It cannot read what is on a page. Connect only clients you trust, and
  note that what they see goes to the AI service behind them.

```
MCP client ──stdio──▶ zen-deck-mcp ◀──WebSocket (127.0.0.1:47652)── Zen Deck ──▶ Zen
```

Using Chrome as well? [Chrome Deck has its own server](../../chrome-mcp/README.md)
on another port, so one agent can use both.

## Install

You need the Zen Deck extension from the same release (see the main
[installation steps](../README.md#install)) and [Node.js](https://nodejs.org) 20 or newer.

### 1. Turn it on in Zen Deck

Open Zen Deck's settings and tick **AI agents (MCP) → Let a local MCP server
control Zen**. It is part of the Dev preset. There is nothing to copy.

### 2. Get the server

Click **Download MCP server** in the same place. That always fetches the version
that belongs to your Zen Deck. Move `zen-deck-mcp.mjs` to a folder where it can
stay, because your MCP client will start it from there. The steps below use a
folder named `.zen-deck` in your home folder.

<details>
<summary>Or download the latest one from a terminal</summary>

macOS or Linux:

```bash
mkdir -p ~/.zen-deck && curl -fL -o ~/.zen-deck/zen-deck-mcp.mjs https://github.com/SanderCokart/browser-deck/releases/latest/download/zen-deck-mcp.mjs
```

Windows (PowerShell):

```powershell
New-Item -ItemType Directory -Force "$HOME\.zen-deck" | Out-Null; Invoke-WebRequest https://github.com/SanderCokart/browser-deck/releases/latest/download/zen-deck-mcp.mjs -OutFile "$HOME\.zen-deck\zen-deck-mcp.mjs"
```

This is the newest stable release. On a canary, download the file from that
release's page.

</details>

Check that it runs. It prints its version. Replace `<home>` with your home
folder, such as `/Users/you` or `C:/Users/you`:

```bash
node <home>/.zen-deck/zen-deck-mcp.mjs --version
```

### 3. Register the server with your MCP client

Use the absolute path to the file.

**Claude Code**

```bash
claude mcp add zen-deck -- node <home>/.zen-deck/zen-deck-mcp.mjs
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`~/.cursor/mcp.json` or a
project's `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "zen-deck": {
      "command": "node",
      "args": ["<home>/.zen-deck/zen-deck-mcp.mjs"]
    }
  }
}
```

Desktop apps don't always see the `PATH` from your shell, especially with version managers such
as nvm, mise or fnm. If the client says it cannot find `node`, set `command` to Node's full path
(`which node` on macOS/Linux, `where.exe node` on Windows).

### 4. Check the connection

Ask the agent to call `zen_status`. Within a few seconds of the client starting the server it
should report `"connected": true`. The extension looks for a server every second, and the first tool calls
wait up to 8 seconds for it. If it isn't connected, the `problem` field says why: no
connection yet, a server from another release holding the port, or a version mismatch.

Turning the option off in the settings disconnects every client, and the extension stops
connecting.

### Updating

Update the extension and the server together: update Zen Deck, download the server again (step 2)
and restart your MCP client. When they come from different releases and
the bridge protocol has changed, `zen_status` reports a version mismatch rather than failing
silently.

### Building from source instead

```bash
pnpm install
pnpm mcp:build
```

This writes the same file to `mcp/dist/zen-deck-mcp.mjs`. Point your client at that path.

## Remote agents over SSH

Use this when the agent runs on another machine, such as a Linux server, and Zen runs on your
own computer. The bridge always connects to `127.0.0.1:47652` on the machine where Zen runs, so
an SSH tunnel carries that port from your computer to the server:

```
Server:    Claude / Cursor ─▶ zen-deck-mcp ◀─ 127.0.0.1:47652 ─┐
                                                                     │  SSH tunnel
Your PC:   Zen Deck extension ─▶ 127.0.0.1:47652 ──────────────┘
```

The bridge stays on loopback at both ends, so nothing on the network can reach it directly.

### Requirements

- Zen, the extension and the bridge (step 1 above) are on your computer.
- The server has `zen-deck-mcp.mjs` (step 2) and its client is registered
  (step 3). Use the server's paths, not your computer's.
- You can log in to the server with an SSH key and no password prompt. Background tunnels can't
  answer a prompt, so set up key-based login first.
- Your computer runs no other zen-deck server on port 47652. A local MCP client that is
  still running holds that port, and the tunnel then fails to bind. Quit it, or remove
  zen-deck from its config, before you start the tunnel.

### 1. Set up the tunnel

Add a host entry to `~/.ssh/config` on your computer (`%USERPROFILE%\.ssh\config` on Windows).
Replace the placeholders with your server's address and login name:

```
Host zen-bridge
    HostName <server>
    User <user>
    LocalForward 47652 127.0.0.1:47652
    ExitOnForwardFailure yes
    ServerAliveInterval 30
```

Run the tunnel once in a terminal. The first time, ssh asks you to accept the server's host key:

```bash
ssh -N zen-bridge
```

The command stays in the foreground and prints nothing while the tunnel is open. Leave it running,
or stop it with Ctrl+C. `ExitOnForwardFailure` makes ssh exit with an error when port 47652 is
already in use, instead of quietly opening a session without the forward.

Once the tunnel is up, Zen connects by itself. The extension retries every few seconds, slowing to
once a minute while nothing answers.

### 2. Keep the tunnel running

Running `ssh -N zen-bridge` by hand works only while the terminal stays open. These steps start it
at login and restart it if the connection drops.

**Windows.** Run this in PowerShell once. It registers a task that starts the tunnel at logon and
restarts it every minute if ssh exits. It uses the OpenSSH client that ships with Windows 10 and 11;
if `ssh.exe` isn't there, install the "OpenSSH Client" optional feature.

```powershell
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -Command `"& 'C:\Windows\System32\OpenSSH\ssh.exe' -N -o BatchMode=yes zen-bridge`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Zen MCP SSH Tunnel' -Action $action -Trigger $trigger -Settings $settings -Description 'Forwards the Zen Deck MCP bridge port to the server.'
Start-ScheduledTask -TaskName 'Zen MCP SSH Tunnel'
```

To remove it: `Unregister-ScheduledTask -TaskName 'Zen MCP SSH Tunnel' -Confirm:$false`.

**macOS.** Find the path to ssh with `which ssh`, then save this as
`~/Library/LaunchAgents/com.zen-deck.tunnel.plist`. Replace `/usr/bin/ssh` if `which` printed
something else.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.zen-deck.tunnel</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/ssh</string>
    <string>-N</string>
    <string>zen-bridge</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
```

Load it with `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.zen-deck.tunnel.plist`.
To stop it, run `launchctl bootout gui/$(id -u)/com.zen-deck.tunnel`. If your key has a
passphrase, add `AddKeysToAgent yes` and `UseKeychain yes` to the `zen-bridge` host entry, and run
`ssh-add` once so the key is in the keychain.

**Linux.** Find the path to ssh with `which ssh`. Then save this as
`~/.config/systemd/user/zen-bridge-tunnel.service`, replacing the ssh path if needed:

```ini
[Unit]
Description=SSH tunnel for the Zen Deck MCP bridge
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/ssh -N zen-bridge
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
```

Enable it with `systemctl --user daemon-reload` and then `systemctl --user enable --now zen-bridge-tunnel.service`.
Run `loginctl enable-linger $USER` once if the tunnel should start at boot, before anyone logs in.
systemd can't answer a passphrase prompt, so the key must work without one, or be loaded into an
ssh-agent that the service can reach.

### 3. Register the server on the remote machine

On the server, follow [Register the server with your MCP client](#3-register-the-server-with-your-mcp-client)
with the server's own path to `zen-deck-mcp.mjs`. The
client on the server starts the server itself, and the server connects to the bridge through the
tunnel. You don't run the server on your computer.

### 4. Check the connection

With the tunnel up and Zen open, ask the agent on the server to call `zen_status`. It should
report `"connected": true`. The server's own bridge listens on its loopback port, so `bridge: listening`
is normal. If it reports `"has not connected"`, check the tunnel first: the ssh session should be
running, and the port is free on your computer.

Anyone who can log in to the server can reach the bridge port, and could drive your Zen while
the tunnel is up. Only use the tunnel on a server where you trust everyone with an account.

## Tools

| Tool                     | What it does                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `zen_status`             | Whether Zen is connected; if not, why (see [Troubleshooting](#troubleshooting))                                                  |
| `zen_list_tabs`          | Totals per space and folder, then tabs (space IDs live here; there is no list-spaces tool)                                       |
| `zen_list_folders`       | Folders, including empty ones, with space, parent, and `path` (`Work / repo / master`)                                           |
| `zen_apply_patch`        | Create, rename and move spaces, folders and tabs as a tree; `dryRun` returns the plan                                            |
| `zen_open_tab`           | Open a URL in a new tab and show it; only `url` is needed                                                                        |
| `zen_activate_tab`       | Focus a tab, switching space if needed                                                                                           |
| `zen_close_tab`          | Close tabs (`tabIds`)                                                                                                            |
| `zen_delete_folder`      | Delete empty folders (`folderIds`); nested empties are removed innermost first                                                   |
| `zen_delete_space`       | Delete spaces and the tabs in them (essentials kept); cannot delete the last space                                               |
| `zen_get_space_icon`     | A space's icon, with its drawing where another browser needs it                                                                  |
| `zen_set_space_icon`     | Set a space's icon: an emoji, a [Lucide](https://lucide.dev/icons) name, or an icon copied from the other Deck; empty removes it |
| `zen_move_tab`           | Place a tab directly before or after another tab in the same space                                                               |
| `zen_get_pinned_url`     | Stored restore URL of a pinned or essential tab, plus the page currently open there                                              |
| `zen_set_pinned_url`     | Set that stored URL (`tabId` + http(s) `url`); does not navigate the tab                                                         |
| `zen_list_timers`        | Running tab timers with the tab, its label and when it ends                                                                      |
| `zen_set_timer`          | Set a timer (`tabIds` + `when`, such as `45m` or `every 25 minutes`); omit `when` to clear                                       |
| `zen_list_todos`         | Tabs marked as todo, with title, URL and where they sit                                                                          |
| `zen_set_todo`           | Mark tabs as todo, or `"done"` to clear them                                                                                     |
| `zen_list_custom_todos`  | Tabless todos (title, timer, status)                                                                                             |
| `zen_add_custom_todo`    | Create a tabless todo (`title`, optional `when` like `20m` or `every weekday at 9am`)                                            |
| `zen_delete_custom_todo` | Delete tabless todos by `ids` from `zen_list_custom_todos`                                                                       |
| `zen_set_color`          | Traffic light: `red`, `orange`, `green`, or `none` to clear                                                                      |
| `zen_detect_forge_tabs`  | Label every open GitHub and GitLab tab (issue, PR or MR number and title); `dryRun` previews it                                  |

Tool results are JSON. Tab lists leave out favicons, which are large data URLs an agent has no
use for.

### Examples

**How many tabs are open, without listing them.** `zen_list_tabs` with `{ "fields": "counts" }`:

```json
{
  "totalTabs": 42,
  "essentialTabs": 3,
  "tabsBySpace": [
    {
      "spaceId": "{3f2a…}",
      "spaceName": "General",
      "active": true,
      "tabCount": 30,
      "folders": [
        { "folderId": "1712…-42", "folderName": "Google", "path": "Google", "tabCount": 3 }
      ]
    },
    { "spaceId": "{9c41…}", "spaceName": "Work", "tabCount": 9, "folders": [] }
  ]
}
```

Folder counts count each tab in its innermost folder only; `path` shows where that folder sits,
for example `Docs / API`.

**Every tab in one call.** `{ "groupBy": "none", "fields": "titles" }` returns a flat `tabs`
list. There is no paging: one call always includes every matching tab.

`zen_list_tabs` options:

| Option     | Values                                                     | Default       |
| ---------- | ---------------------------------------------------------- | ------------- |
| `fields`   | `counts`, `titles`, `titles_urls`, `full`                  | `titles_urls` |
| `groupBy`  | `space`, `folder` (space, then folder), `none` (flat list) | `space`       |
| `spaceId`  | only this space                                            |               |
| `folderId` | only this folder, including its subfolders                 |               |

Essential tabs are shared by every space, so they never appear under a space. They are listed
under `essentials`, marked `"global": true`, and in `full` mode have `"spaceId": null`. A tab
with a traffic-light color includes `"color": "red"` (or `orange` / `green`). A pinned tab that
is not an essential includes `"pinned": true`. Rename a tab with `zen_apply_patch` (`type: "tab"`, `id`, `name`).

**Per-tab host overrides.** A tab node in `zen_apply_patch` accepts `hostOverrides`, which replaces
the tab's list (`[]` clears): `{ "type": "tab", "id": 118, "hostOverrides": [{ "ip": "10.0.0.5",
"hostnames": ["app.test", "*.app.test"], "description": "Staging", "enabled": true }] }`.

**Edit a pinned tab's restore URL.** `zen_get_pinned_url` with `{ "tabId": 118 }` returns `url`
(what the tab restores to) and `currentUrl` (the page open now). `zen_set_pinned_url` changes
the stored URL without navigating.

**Color tabs red, orange or green.** `zen_set_color` with `{ "tabIds": [118, 119], "color": "green" }`.
`"color": "none"` clears it. Color also shows on `zen_list_tabs`.

Firefox tab IDs change if a tab is closed or restored — write tools say so, and `zen_list_tabs`
has the current IDs. Space IDs are on `tabsBySpace`.

**A nested layout in one call.** `zen_apply_patch` with a space whose children inherit its id:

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

Each node in the result is `created`, `patched`, `moved` or `failed`, with the resolved id.
`dryRun: true` returns that plan without changing Zen. Nested children do not need `spaceId`
or `folderId`. New tabs need a `url`. Patching an existing tab does not change its URL.

## Behaviour worth knowing

- **Folders hold pinned tabs.** That is Zen's model, so creating a folder with tabs, or moving
  tabs into one, pins them.
- **Pinned tabs at a space root** use `"pinned": true` on a tab node (unpin with `false`).
  A tab that stays in a folder cannot be unpinned, and `essential` overrides `pinned`. A newly
  pinned tab stores the page it loads as its pinned URL.
- **New tabs open in the background.** Their title stays "New Tab" until the page loads.
  Use `zen_activate_tab` if you need to switch to one.
- **`zen_apply_patch` creates when a node has no `id`**, so repeating a create-heavy tree will
  duplicate unless you pass the ids back. It does not close or delete.
- **Essential tabs** are marked with `"essential": true` on a tab node (and cleared with
  `false`). Patch clears essential before a move, then sets it last.
- **Reordering stays within a space.** Move the tab to the target's space first (`zen_apply_patch`).
- **Closing and deleting are explicit.** `zen_close_tab`, `zen_delete_folder`, and
  `zen_delete_space` take id arrays. Empty folders are deleted innermost first.
  Deleting a space closes the tabs in it (essentials are kept) and refuses to remove the last
  space. The tools still cannot navigate an existing tab or read page contents.
  `zen_apply_patch` does not delete.
- **Several sessions share one connection.** Only one process can listen on port 47652, so the
  first server owns the connection and servers started later, for example by another Claude or
  Cursor window, pass their calls through it. When the owner closes, another one takes over within
  about a second; a call that was running at that moment fails and says so. Sharing needs servers
  from the same release. Two Zens with Zen Deck cannot both connect: the first one stays, the
  other waits. `ZEN_BRIDGE_PORT` changes the server's port for testing only; the extension always
  connects to 47652.

## Troubleshooting

`zen_status` reports `connected`, the bridge state, this server's `pid` and `version`, and, when
something is wrong, a `problem` that says what to do:

| `bridge` or `problem`                                 | Meaning and fix                                                                                                                                                              |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `held`: "held by another zen-deck MCP server"         | Another MCP client runs a server from a different release, which cannot share (`portHolder` has its process ID). Update it or restart that client.                           |
| `shared`                                              | Not a problem: this server works through the one in `sharedThrough`.                                                                                                         |
| `transient`: "briefly unavailable"                    | The port was released moments ago, for example a connection in TIME_WAIT. It retries every second.                                                                           |
| `other-program`                                       | Something else is using port 47652. Stop that program.                                                                                                                       |
| "has not connected since this server started"         | Zen isn't open, the installed extension has no bridge, or "AI agents (MCP)" is off.                                                                                          |
| "Version mismatch"                                    | The extension and the server come from different releases. Install both from the same one.                                                                                   |
| "Zen Deck disconnected at …"                          | Zen closed or restarted; it reconnects within a few seconds once it is open.                                                                                                 |
| SSH: `bind [127.0.0.1]:47652: Address already in use` | Your computer already runs a server on port 47652. Quit the MCP client that started it, then start the tunnel again (see [Remote agents over SSH](#remote-agents-over-ssh)). |

## Development

- Releases attach `mcp/dist/zen-deck-mcp.mjs` next to the extension zip (see
  `scripts/release.mjs`); `scripts/build-mcp.mjs` stamps the package version into it.
- `mcp/server.ts` is the entry point, `mcp/tools.ts` defines the tools, and
  `mcp/bridge.ts` names what is Zen Deck's own. The WebSocket side, which both Decks use, is
  `packages/mcp-bridge`.
- The wire protocol shared with the extension lives in `packages/deck/src/shared/messaging/bridge-protocol.ts`.
  The extension side is `features/bridge/`, and the Zen operations themselves are in
  `public/experiment/zenTabs/api.js`, reached through `features/zen/adapter.ts`.
- To add an operation: add a command to `bridgeCommandSchema`, implement it in the experiment
  (and its `schema.json`), expose it on the adapter, handle it in
  `features/bridge/background/zen-commands.ts`, then register a tool in `mcp/tools.ts`.

Credits: fork of [Anton Dobrovinskiy's Zen Tab Search](https://github.com/AntonDobrovinskiy/Zen-Tab-Search)
(MIT). UI kit and sounds: [Shu Ding's SPEC-01](https://github.com/shuding/spec-01).
