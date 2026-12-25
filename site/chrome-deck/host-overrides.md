# Host overrides

Send hostnames to an IP address you choose, like a hosts file you can switch on
and off. `app.example.com` goes to your staging server, while the address, the
certificate check and the cookies stay those of `app.example.com`.

This is a developer feature. It is off by default, and you can use everything
else in Chrome Deck without it.

> Chrome shows Chrome Deck as **TabDeck**, so that is the name on this page.

1. Turn on **Host overrides** in Settings. It is part of the Dev preset.
2. Open the editor with the ⇄ button beside the search field, or with **Host
   overrides…** in a tab's menu.
3. Add a hostname and an IP. `*.example.com` covers every subdomain, and **Paste
   hosts file** imports lines you already have.

The toolbar icon shows ⇄ while a route is on.

<Shot name="host-overrides" alt="The host overrides editor with a route that is on" />

## In short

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

## What the helper needs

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

## Install the helper

The editor shows these steps while a route is on. The file comes from the
extension itself, not from a website.

<Shot name="host-helper-setup" alt="The setup steps for the helper, with the install command" />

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

## What it puts on your computer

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

## What it can and cannot see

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

<Shot name="host-single-tab" alt="A route for a single tab, with what decrypting means and the Trust certificate button" />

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

## Check it yourself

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

The source is in [`apps/chrome-host-helper/src`](https://github.com/SanderCokart/browser-deck/tree/main/apps/chrome-host-helper/src).
The installed file is a readable script that you can open in an editor.

## Remove it completely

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

## Good to know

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
