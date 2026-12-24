# Chrome Deck host overrides: findings

Investigated 2026-12-24 on `feature/chrome-host-overrides` at `2fb9265`.
No product code was changed for it. Only the per-tab prototype ran in a browser (results in A).

**Since then (2026-12-24):** everything below is fixed, except MCP host overrides,
which stay unsupported. The text is kept as it was found. Two corrections:

- **C10 was not real.** _Ran:_ Chromium 156 opened about 150 connections to one proxy
  port, not 32, so nothing was changed.
- **C7** is fixed in Chrome Deck only. Zen Deck still routes with the feature off.

Bookmark tab works again: its permission is back, which 1.0.0 also had. Overview:
`.agents/handoff.md`.

**Labels.** _Source_ = read in the linked docs or Chromium source. _Code_ = read in
this repo. _Ran_ = tried on this Windows PC. _Assumed_ = needs the prototype.

**Paths.** `DECK/` = `packages/deck/src/`, `CD/` = `apps/chrome-deck/`,
`HH/` = `apps/chrome-host-helper/src/`, `ZEN/` = `apps/zen-deck/`.

## Summary

- **Per-tab routes look possible, with our own helper and no third-party proxy.**
  Chrome's proxy script cannot see the tab, but a `declarativeNetRequest` session
  rule can put a tag on each tab's requests, and the helper can route by that tag.
- **HTTPS is the cost.** The tag is inside the encryption, so for per-tab
  hostnames the helper has to decrypt. Chrome then has to trust a certificate
  made on this PC. It can be one certificate per routed hostname instead of a
  certificate authority, which limits the damage if a key leaks.
- **Cheaper fallback:** use the routes of the tab in front, and block conflicting
  requests from background tabs. No certificate, but not two tabs at once.
- **Closed tabs:** 8 gaps to fix. The main ones are Host overrides, the Reload
  icon, custom quick actions, "clear and close" for todos, and automatic
  issue/PR names.
- **The side panel never offers Host overrides, for loaded tabs either.**
- **Hosts defects:** 0 high, 4 medium, 6 low. The Windows launcher itself worked
  in a test with the same pipes and quoting.

## A. Overrides per tab

### What Zen Deck offers

| Part                 | Behaviour                                                                                                                | Where                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Storage              | A list per tab in the tab's session data: survives a restart, goes when the tab closes. All-tabs list in `storage.local` | `ZEN/features/hosts/background/host-override-service.ts:37,98-126`                                      |
| Precedence           | The tab's own match wins, otherwise the all-tabs match                                                                   | same, `:276-304`                                                                                        |
| Requests with no tab | Service workers and similar use all-tabs routes only                                                                     | same, `:306-322`                                                                                        |
| Inheritance          | None found: a tab opened from a routed tab starts empty                                                                  | no code for it                                                                                          |
| Failure              | Goes to a dead proxy, never to the real server                                                                           | same, `:43-48`                                                                                          |
| Feedback             | Badge and tooltip per tab, notification on first use, hostnames seen per tab                                             | same, `:83-96,139,215-274`                                                                              |
| UI                   | "This tab / All tabs" switch, "Other tabs" list, native context submenu                                                  | `DECK/features/hosts/ui/HostOverridesPopup.tsx`, `ZEN/features/hosts/background/context-menu.ts:44-172` |
| MCP                  | `hostOverrides` on a tab node replaces the tab's list; `[]` clears                                                       | `ZEN/mcp/tools.ts:43-55`, `ZEN/mcp/patch-tree.ts:577-587`                                               |

### Where Chrome turns it off

| Gate                                              | Where                                                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Capability `tabHostOverrides: false`              | `DECK/features/settings/model/complexity.ts:218-230`                                                                |
| Editor window opened without tab scope            | `CD/entrypoints/host-overrides-popup/main.tsx:16`                                                                   |
| Overlay label and view                            | `DECK/features/search/ui/SearchApp.tsx:1494,1594`, `OmnibarViewPanel.tsx:19,36,63`                                  |
| Per-tab requests return `[]` or throw             | `CD/features/deck/background/message-router.ts:292-297`, `CD/features/hosts/background/host-override-service.ts:21` |
| MCP rejects `hostOverrides`                       | `apps/chrome-mcp/src/patch-tree.ts:358`, `src/tools.ts:49`                                                          |
| Messages carry only a numeric `tabId`, no Deck id | `DECK/shared/messaging/protocol.ts:210-213,417-446,736`                                                             |
| Proxy script and helper route by hostname only    | `CD/features/hosts/model/pac.ts`, `HH/host-proxy.ts:201,271`                                                        |

The switch, the "Other tabs" list and moving groups between scopes already exist
in the shared UI. Storage is mostly there too: `tabValueHub` keeps values by Deck
tab id and they survive unloading (`CD/features/deck/background/tab-values.ts`).

### Why the simple ways fail

1. The proxy script receives a URL and a host, and nothing about the tab. For
   HTTPS the path is removed too
   ([proxy.md](https://chromium.googlesource.com/chromium/src/+/main/net/docs/proxy.md)). _Source._
2. Chrome shares connections between tabs. A pooled connection is keyed by
   destination, privacy mode, partition and a few network settings, not by tab
   ([client_socket_pool.h](https://chromium.googlesource.com/chromium/src/+/main/net/socket/client_socket_pool.h)).
   The partition comes from the top page's site
   ([network_anonymization_key.h](https://chromium.googlesource.com/chromium/src/+/main/net/base/network_anonymization_key.h)),
   so two tabs on the same site share one. HTTP/2 sessions are keyed much the same way
   ([spdy_session_key.h](https://chromium.googlesource.com/chromium/src/+/main/net/spdy/spdy_session_key.h)). _Source._

So for two tabs on the same hostname, knowing the tab when a tunnel **opens** is
not enough. The next tab can reuse that tunnel. The tab must be known per
**request**.

### Options, best first

| #   | Option                                                           | True isolation?                                            | What breaks or costs                                                                                                                                    | New permission and warning                                                                         | Effort                           |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | **Tag requests by tab; helper decrypts per-tab HTTPS hostnames** | Yes, for requests that belong to a tab                     | Local certificate trust; helper must check the real server's certificate itself; HTTP/1.1 only at first; service workers use all-tabs routes, as in Zen | `declarativeNetRequestWithHostAccess`: no install warning                                          | Large                            |
| 2   | **Front tab's routes, background conflicts blocked**             | No, one tab at a time per hostname                         | A page still loading breaks when you leave the tab; side-by-side windows: only the focused one works                                                    | Same permission as 1                                                                               | Medium                           |
| 3   | Debugger `Fetch`: helper fetches, extension answers the request  | Yes for pages and subresources, not WebSockets _(assumed)_ | "Debugging this browser" bar in every window; no streaming; ends if the user presses Cancel                                                             | `debugger`: "Access the page debugger backend" and "Read and change all your data on all websites" | Large                            |
| 4   | Proxy login carrying the tab id                                  | **No**                                                     | Connection reuse defeats it for HTTPS                                                                                                                   | `webRequest`, `webRequestAuthProvider`                                                             | Not worth it                     |
| 5   | Separate proxy settings for incognito                            | One extra set of routes, not per tab                       | Separate logins; user must allow the extension in incognito                                                                                             | None                                                                                               | Small, does not meet the request |
| 6   | Redirect a tab to a marked hostname or port                      | No                                                         | Changes the address, origin, cookies and certificate name                                                                                               | As 1                                                                                               | Rejected                         |
| 7   | Browser context with its own proxy, over the debugger            | Would isolate                                              | Not available to extensions: Chrome answers "Not allowed" outside a browser-level connection                                                            | `debugger`                                                                                         | Not possible                     |

Evidence:

- **Tags (1).** `tabIds` works only in session rules, which are cleared when the
  browser closes. The `WithHostAccess` permission shows no install warning
  ([docs](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)).
  Rules match on the tab of the request's frame
  ([request_params.cc](https://chromium.googlesource.com/chromium/src/+/main/extensions/browser/api/declarative_net_request/request_params.cc)),
  so iframes and subresources should be covered. _Source, coverage assumed._
- **Certificates (1).** On Windows, Chrome reads `TrustedPeople` from the **computer's**
  stores only, which needs an administrator; the user's own is ignored
  ([trust_store_win.cc](https://chromium.googlesource.com/chromium/src/+/main/net/cert/internal/trust_store_win.cc)).
  _Ran: refused._ From the user's own **Trusted Root** store it accepts a self-signed
  certificate that is no authority, for its hostnames only. _Source; not tried._ Windows
  asks the user to confirm adding to and deleting from that store.
- **Proxy login (4).** `onAuthRequired` does give a tab id and `isProxy`
  ([docs](https://developer.chrome.com/docs/extensions/reference/api/webRequest)).
  But saved proxy logins are deliberately not partitioned
  ([http_auth_cache.h](https://chromium.googlesource.com/chromium/src/+/main/net/http/http_auth_cache.h)).
  A helper could refuse reused logins, but it still cannot see which tab uses an
  open tunnel. _Source._
- **Debugger (3, 7).** The allowed domains include `Fetch` and `Network`, not
  `Security`, so a tab cannot be told to ignore certificate errors either
  ([docs](https://developer.chrome.com/docs/extensions/reference/api/debugger)).
  Context creation needs browser access
  ([target_handler.cc](https://chromium.googlesource.com/chromium/src/+/main/content/browser/devtools/protocol/target_handler.cc)). _Source._
- **Incognito (5).** `regular`, `regular_only`, `incognito_persistent` and
  `incognito_session_only` are the only scopes
  ([types.json](https://chromium.googlesource.com/chromium/src/+/main/extensions/common/api/types.json)). _Source._
- Warnings: [permissions list](https://developer.chrome.com/docs/extensions/reference/permissions-list).

### Recommendation: option 1, prototype first

How it would work:

1. Store tab groups by Deck tab id in `tabValueHub`.
2. For each live tab with routes, add one session rule: `tabIds: [chromeTabId]`,
   the routed hostnames, and `set` a header holding a random token.
3. The helper maps token to that tab's routes, removes the header, and falls back
   to all-tabs routes. With neither, it connects normally by DNS.
4. Plain HTTP needs nothing more: the helper already sees those headers.
5. For HTTPS, only hostnames with a per-tab route are decrypted. Hostnames with
   only all-tabs routes stay tunnelled untouched, as now.

What to design for:

- **New tabs race the rule.** `tabs.create` (`CD/features/deck-state/background/adapter.ts:259`)
  starts loading before the tab id is known. A tab with routes must open blank,
  get its rule, then navigate.
- **Fail closed.** After a browser restart the rules are gone while Chrome still
  has the proxy script. Routed names must be refused until the rules are back.
- **Tokens must be random**, so a page cannot pick another tab's route.
- **`requestDomains` also matches subdomains.** The helper must still check the
  exact hostname.
- **Shared by all tabs:** cookies and the HTTP cache. One tab may show a file cached from
  the other's server. _Assumed; Zen probably has this too._
- **WebSockets:** the opening handshake can be tagged _(assumed)_.
- **CORS preflights** may go out without the tag _(assumed)_.

**Main cost: security.** Private keys live in the user's folder. With per-hostname
certificates, a stolen key can impersonate only the routed hostnames, and only to
this user. The helper must fully check the real server's certificate and show a
clear error, because Chrome can no longer do that. A web store reviewer may ask
about this; no rule against it was found, but store policy was not studied.

**Fallback: option 2.** Give each IP its own helper port. Switching the front tab
then moves new requests to another proxy, and Chrome does not reuse the old
connections. _Source for HTTP/2; assumed for the rest._ Session rules block routed
hostnames in background tabs whose route differs, so nothing reaches the wrong
server. It can also serve HTTPS for users who refuse the certificate.

### Smallest prototype

A throwaway extension, about 50 lines, with a small Node proxy. Two local HTTPS servers return
"A" and "B" for the same test hostname. Put one self-signed certificate in
`Cert:\CurrentUser\TrustedPeople` (this needs the user's yes; remove it after).
Open two tabs on that hostname at once and check:

1. Each tab gets only its own letter over 100 mixed requests: page, image, iframe, `fetch`.
2. Chrome shows no certificate error, and Windows shows no prompt when adding it.
3. A `wss://` connection carries the tag.
4. A cross-origin `fetch` that needs a preflight: is the preflight tagged?
5. What service worker and shared worker requests carry.
6. Whether a new tab's first request can miss the rule.

If 1 or 2 fails, choose option 2. Items 3 to 6 only change the documented limits.

### Prototype results (2026-12-24)

Run in Playwright's Chromium 156 on Windows, with two local HTTPS servers for one
test hostname and a decrypting Node proxy (HTTP/1.1). **Certificate checks were
switched off**, so trusting a real certificate is still untested.

| Check                                                                                     | Result                                                                               |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Two tabs, one hostname, two IPs at once: 100 mixed images, iframes and `fetch` calls each | Fully separate, also when both tabs used the same connection                         |
| WebSocket, keepalive `fetch`, worker script and its requests                              | Separate                                                                             |
| Cross-origin `fetch` with a CORS preflight                                                | Separate, preflight tagged too                                                       |
| Tab opened blank, tagged, then navigated                                                  | Always tagged                                                                        |
| Tab created with its address, tagged straight after                                       | First request untagged 10 out of 10 times: open blank first                          |
| `window.open` from a routed tab                                                           | Untagged: no inheritance                                                             |
| Service worker script                                                                     | Untagged; not registered when untagged requests are refused                          |
| Shared worker                                                                             | **Shared between the tabs**: both got B's script, and its own requests were untagged |
| Favicon                                                                                   | Sometimes requested untagged                                                         |
| Untrusted certificate, checks on                                                          | Chrome refuses the page, as expected                                                 |

With the certificate in `CurrentUser\TrustedPeople`, checks on: Chrome still refused
the page. The product uses `CurrentUser\Root` instead, which only the user can
confirm. Cached files stay apart over HTTP (`verify:host-tabs`); over HTTPS that
check needs a trusted certificate, as Chrome does not cache with certificate errors
(_assumed_).

## B. Options that vanish when a tab is closed

The reading is right: a closed (unloaded) tab is a Deck row whose Chrome tab is
gone. The cause is mostly one check. Rows get `id: null` unless they are live **in
this window** (`CD/features/deck-state/background/snapshot.ts:69-86`), and several
places require that number instead of using the Deck id. **So tabs open in another
window lose the same options.**

### Gaps to fix

| #   | Option                                 | What happens                                           | Gate                                                                                                      | Can it work while closed?                                                                         |
| --- | -------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| B1  | Context menu: Host overrides…          | Hidden                                                 | `DECK/features/search/ui/components/TabContextMenu.tsx:595,621`                                           | Yes, today: Chrome routes are for all tabs. Per tab, store by Deck id and apply on load           |
| B2  | Side panel: Host overrides…            | Hidden for **every** tab                               | `CD/features/sidebar/ui/TabSidebar.tsx:975` (`hosts: false`), handler does nothing at `:1006`             | Yes                                                                                               |
| B3  | Row icon: Reload                       | Hidden, though the menu's Reload works                 | `DECK/features/search/ui/components/TabActions.tsx:219`                                                   | Yes, the background accepts Deck ids (`CD/features/deck-state/background/ui-requests.ts:171-187`) |
| B4  | Custom quick actions                   | Hidden, and the click handler gives up too             | `TabActions.tsx:236-238`, `SearchApp.tsx:696-697`                                                         | Yes: timer, status, tag and close all accept Deck ids                                             |
| B5  | Todos: clear and close                 | Marked done but silently not closed                    | `CD/features/deck/background/message-router.ts:195-197` closes only `tabIds`                              | Yes, use the Deck close path                                                                      |
| B6  | Automatic ISSUE / MR / PR names        | Name disappears, so grouping by issue can change       | `CD/features/deck/background/snapshot.ts:109` passes no Deck ids; `tab-labels.ts:18-21` drops the Deck id | Yes, it is still stored by Deck id                                                                |
| B7  | Folder: Unload all tabs                | Skips tabs open in another window; disabled if all are | `SearchApp.tsx:2429-2441`, `TabSidebar.tsx:1198,1522`                                                     | Not needed for closed tabs; fix for other windows                                                 |
| B8  | Current-tab strip: timer, todo, status | Empty while a closed tab's placeholder is on screen    | `SearchApp.tsx:1537-1542` looks up `currentTabId ?? -1`                                                   | Yes, use the Deck id                                                                              |

None has a comment, doc or test found that calls it deliberate. The plan says the opposite:
values kept per tab survive unloading (`.agents/deck-state-plan.md`, story 13).

### Correct or acceptable

| Option                         | While closed                                                                                            | Why                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Context menu: Unload           | Hidden (`TabContextMenu.tsx:385-387`)                                                                   | Deliberate, tested in `TabContextMenu.test.tsx:993`                  |
| Row Close icon on a pin        | Hidden (`TabActions.tsx:91`; side panel `TabSidebar.tsx:666`)                                           | Deliberate: a pin's × unloads. The menu's Close tab still removes it |
| `> close`                      | Does nothing, but plays the success sound (`SearchApp.tsx:1027-1031`)                                   | Close means unload here. Minor: say nothing was open                 |
| Hostnames seen in the tab      | Empty                                                                                                   | Needs a live page. The saved URL's hostname could be offered         |
| Hosts button in overlay header | Works, without the tab's name                                                                           | `SearchApp.tsx:461-464,1491-1512`                                    |
| MCP `detectForgeTabs`          | Skips closed tabs without saying so (`CD/features/bridge/background/chrome-bridge-commands.ts:520-521`) | Needs a live page; should report what it skipped                     |
| MCP host overrides             | Unsupported for every tab                                                                               | Follows part A                                                       |
| Alt+R, Alt+T, Ctrl+W           | Act on the tab in front (`CD/entrypoints/background.ts:118-129`)                                        | By nature                                                            |

These work while closed: rename, copy link, pin, essential, move to folder, pinned
URL, todo, status, timer, tags, `>` commands other than close, timer notifications, and the
other MCP tab commands. The toolbar popup and New Tab have no extra gate found.

**Zen Deck** hits this far less. Its unloaded tabs normally keep a browser id, so
the same checks pass, and it loads host overrides for tabs in spaces not opened
yet (`ZEN/entrypoints/background.ts`, `getAllTabHostOverrides`). Only a tab with
no extension id (`-1`, `ZEN/public/experiment/zenTabs/api.js:710`) loses them.

## C. Other defects

### Medium

**C1. A slow first start leaves HTTPS routes dead.** The helper gets 5 s to
answer (`CD/features/hosts/background/host-helper.ts:11,128-131`). On a timeout the
port is closed (`:143-146`). A retry is scheduled only if the helper had answered
before (`:94-98`). Input: a route on, and Node taking over 5 s at login. Result:
HTTPS on routed names is refused until the worker restarts or the editor opens.

**C2. A fixed helper never reaches users.** The file name and the "outdated" check
use only the protocol number (`CD/features/hosts/model/helper-setup.ts:8`,
`host-helper.ts:136-142`). Input: a release fixes a helper bug with the same messages.
Result: nobody is told, and a new download is saved as `… (1).mjs` while the
copied command installs the old file. This affects every helper fix below.

**C3. The install command assumes the Downloads folder.**
`node "$HOME/Downloads/…"` (`helper-setup.ts:20`) fails when Downloads was moved
(common with OneDrive or a second drive), when Chrome asks where to save, or in
Command Prompt, where `$HOME` is not expanded. Result: "Cannot find module".

**C4. A route for `localhost` looks on but does nothing.** The editor accepts
`localhost` and `*.localhost` (`DECK/shared/messaging/protocol.ts:135-144`). Chrome
never proxies them
([implicit bypass rules](https://chromium.googlesource.com/chromium/src/+/main/net/docs/proxy.md#implicit-bypass-rules)).
Result: the page reaches the local machine while the badge says a route is
active. Only hosts-file import skips them (`DECK/features/hosts/model/hosts-file.ts:8`).
The README mentions the limit; the editor does not.

### Low

**C5. The recorded Node.js path can be temporary.** `HH/main.ts:25` saves
`process.execPath`. _Ran:_ through a folder junction, Node reports the junction
path, not the real one. Version managers that make a junction per terminal (such as fnm)
remove it later. The launcher then tries `node` on PATH, and without one it exits
with code 1 (_ran_). A version folder that is later deleted has the same effect.

**C6. A lost helper can stay lost longer than intended.** Retries wait up to 60 s in
`setTimeout` (`host-helper.ts:94-98`). With the port gone nothing keeps the worker
awake, and Chrome may stop it after about 30 s, losing the timer. Until something
wakes it, the proxy script points at a dead port, so plain HTTP fails too.

**C7. Turning the Hosts feature off leaves routes on.** The switch hides the UI
(`complexity.ts:110`), but neither hosts service reads it. Pages keep being
routed with no visible control. Same in Zen Deck.

**C8. A second editor window can open.** Its window id is kept only in memory
(`CD/features/hosts/background/popup.ts:4`), so it is forgotten when the worker sleeps.

**C9. `--user-data-dir` does nothing on Windows.** The help text offers it
(`HH/main.ts:12-13`), but the Windows path ignores it (`HH/install.ts:166-177`).
Chrome on Windows finds helpers only through the registry
([launch_context_win.cc](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/extensions/api/messaging/launch_context_win.cc)),
so the option should be removed from the text there.

**C10. All routed sites share 32 connections.** Chrome allows an HTTP/1.1 proxy 32
at a time (proxy.md, above), and every routed hostname uses one helper port
(`pac.ts`). Pages with many long-lived requests could stall. Limit is _source_; the
effect was not measured.

**Outside hosts, found on the way: Bookmark tab fails for every tab.** The menus call
`browser.bookmarks` (`SearchApp.tsx:2160-2166`, `TabSidebar.tsx:1365`), but the
permission was dropped as unused in `fc39117`. The error is only logged.

### Windows install path: checked and fine

- _Ran:_ a batch file with the same lines as `launcherScript` passed binary data
  through unchanged. That included a path with spaces, brackets and an accent,
  using Chrome's own `cmd /d /s /c` form. Start took about 50 ms with a stub.
- _Source:_ the registry key is right for Chrome, both registry views are read,
  and non-`.exe` hosts are started through `cmd.exe`.
- **Not tested:** the real helper started by real Chrome, the `reg add` step, and whether
  Chrome warns about downloading an `.mjs` file.

## Proposed fixes, in order

1. **Closed-tab gates (B1, B3, B4, B5, B6, B8).**
   Files: `TabContextMenu.tsx`, `TabActions.tsx`, `SearchApp.tsx`, `message-router.ts`,
   `snapshot.ts`, `tab-labels.ts`, `protocol.ts` (let hosts messages take a Deck id).
   Tests: each option on a tab with `id: null`, for unloaded and for open elsewhere;
   labels in `snapshot.test.ts`; `clearTodos` with `deckTabIds`. Depends on: nothing.
2. **Side panel hosts entry and folder unload (B2, B7).**
   Files: `TabSidebar.tsx`, `SearchApp.tsx`. Tests: menu opens the editor; unload sends
   Deck ids. Depends on: 1.
3. **Helper version and install command (C2, C3, C5, C9).**
   Files: `host-helper-protocol.ts`, `helper-setup.ts`, `host-helper.ts`, `HH/main.ts`,
   `HH/install.ts`, `HH/serve.ts`. Add a build version to the report and file name; resolve the real
   Node.js path; let the user pick or paste the file's location. Tests: older build
   is reported as outdated; junction path is resolved. Depends on: nothing. **Do this
   before any other helper change.**
4. **Helper retry (C1, C6).** File: `host-helper.ts`, `register.ts`. Retry after a timeout too, and use
   `chrome.alarms` for long waits. Tests: late first answer; worker restart while waiting. Depends on: nothing.
5. **Editor honesty (C4, C7, C8).** Files: `protocol.ts` or `host-override.ts`,
   `host-override-service.ts`, `popup.ts`. Tests: `localhost` refused in Chrome but still
   allowed in Zen; the outcome chosen for C7. Depends on: question 3.
6. **Bookmark permission.** File: `CD/wxt.config.ts`, or remove the menu items. Test: manifest has what
   the menus use. Depends on: question 4.
7. **Try the helper on real Windows Chrome.** Depends on: 3.
8. **Per-tab prototype**, then a decision. Depends on: question 1.
9. **Per-tab routes: storage, rules, plain HTTP.** Files: `host-override-service.ts`,
   `register.ts`, `pac.ts`, new session-rule module, `adapter.ts`, `host-proxy.ts`,
   `host-helper-protocol.ts`, `wxt.config.ts`, `complexity.ts`, `message-router.ts`,
   `apps/chrome-mcp`. Tests: precedence, unload and reload, restart, unknown token refused, header
   never forwarded. Depends on: 1, 3, 8.
10. **Per-tab HTTPS** by certificate, or option 2. Files: `apps/chrome-host-helper`, editor setup screen.
    Tests: bad server certificate refused; two tabs, one hostname, two IPs. Depends on: 9.
    C10 can be solved here with one port per IP.

## Questions for the user

1. Is a locally trusted certificate per routed hostname acceptable for per-tab HTTPS? If not, option 2 is the best available.
2. Do you need two tabs on the **same hostname** with different IPs at the same moment, or is switching between them enough? If switching is enough, option 2 may be all you need.
3. Should turning the Hosts feature off also stop the routes (C7)?
4. Bring back the bookmarks permission, which adds the warning "Read and change your bookmarks", or remove Bookmark tab?
5. Should a tab opened from a routed tab inherit its routes? Zen Deck does not.
6. Is Windows enough for the first per-tab HTTPS version? Certificate trust works differently on macOS and Linux.
