# Handoff

Updated 2027-01-01 — replaces earlier entries; git history is the log.
Read the root `AGENTS.md` and the touched app's `AGENTS.md` first.

## Release 1.1.0 and 5.8.0: drafts are up, the user publishes (2027-01-01)

- `main` and `development` are the same commit, and the site is published from it. Both
  releases are **drafts** on GitHub with their files and tags. Left for the user: upload
  `chrome-deck-1.1.0-chrome-store.zip` with the list at the top of `store/listing.md`, and
  publish the two drafts.
- Something still wrong in a draft? Fix it, delete the draft and its tag, and run that
  app's release command again (State, below).
- **The store page is not public yet on purpose**: it goes live with 1.1.0. Until then the
  links to it in the READMEs and the site lead nowhere, so the upload should not wait long.
- A GitHub install of 1.0.x gets a new extension id with 1.1.0 and starts empty once; the
  notes and the install page say so. 1.0.x has no export.
- `tabGroups` is out of the manifest: nothing used it any more.
- **Recordings run Deck's own code** (`apps/chrome-deck/screenshots/browser-mock.ts`: the
  real adapter and requests on `fake-chrome.ts`). A new request about tabs, folders or
  spaces needs nothing there. Zen Deck's mock is still hand-made.
- Screenshots of both apps take half a minute each (4 workers). Clips: split the flows over
  two runs with `PORT=…`; all of them take about two minutes.

## Tabs: what the user reported while testing (2027-01-01)

- **A space came back on the wrong tab (Chrome).** Closing a tab Chrome's own way shows the
  strip's neighbour first, often of another space, and Deck took that as a pick. `register.ts`
  skips an activation whose tab is no longer on screen. Restored background tabs no longer
  count as used. **Going to a space never loads a tab**: with none open there it is the New
  Tab page (the user was firm on this), and one that is already on screen stays (`openTabOf`).
- **Ctrl+W on a pin that browsed away** goes to its pinned URL first. The user wants
  this strict: any other address goes home first, at any moment. The one exception is where
  the pinned URL led **by itself** after Deck sent it there (`session.homes`, redirects and
  apps that move on as they start), or such a pin could never be closed. A time window for
  that was wrong: it also took the user's own quick click for a redirect.
  Only the key does this, not the row's button. Chrome only, decided by
  the user: Zen Deck cannot take over Ctrl+W, and Zen has most of this built in.
- **Search engine per tab, both apps**: `tab.searchEngine` (Chrome `tab-search-engines.ts`,
  Zen session value `tabSearchEngine`), rules in `search/model/tab-search-engine.ts`. Chosen
  over a tab it is that tab's; on a New Tab page or in Settings it is the default. A results
  page sets it too (`searchEngineOf` in core).
- **Bookmark is in both apps** (asked for before the release). Zen Deck has the `bookmarks`
  permission for it; its updater installs without asking about that. Firefox and Zen have
  another id for the bar (`BAR_IDS` in `bookmark-tabs.ts`).
- GitHub/GitLab labels have the tag's right-click (`TagSearchContext`, apart from the tags).
- `pnpm verify:tabs` checks all of this in Chromium.

## First-run setup, both apps (2027-01-01)

- Eight steps in the search itself: `packages/deck/src/features/onboarding/` (code map in
  `packages/deck/AGENTS.md`). The user set the order and what is in it: complexity, theme,
  quick actions, size, sound, gaps, details, AI agents.
- Every change is saved at once, as on the settings page; but nothing before the
  user does something: hidden pages run it too, and saving then would beat Zen's restore of
  the settings backup. It shows Simple until then.
  "Skip this step" puts the step's storage keys back (`STEP_KEYS`), "Skip setup" keeps what
  is set and starts no tour, Finish starts it. Closing the search keeps the step.
- At the size step only the example follows the sizes (`sizes` on `SearchShell`): a slider
  that grows along moves away from under the pointer.
- The example lists search results, because the Spaces, Essentials and Sections gaps do
  nothing in the normal list (its tiles and rows have fixed or tab gaps). Worth a decision.
- Nothing gets lost by passing Simple: `groupSubfolders` used to be stored as off with it.
- Zen's in-page overlay (content script) has no setup, so there the search just opens.

## Tutorial, both apps (2027-01-01)

- Starts after the first-run setup, and again from Settings. People who already did the
  setup are not shown it by themselves.
- The user will reorder the steps: they are one array, `TUTORIAL` in
  `packages/deck/src/features/tutorial/model/steps.ts`. Nothing else may know the order
  (the tests list ids per preset, so those follow).
- **It is static on purpose** (the user asked): own space "Tutorial" with fixed pages
  (`model/demo.ts`), searches filled in (`prefill`), rings on one named row's button
  (`rings`). While it runs the search lists only that space (`useDemoSnapshot`).
- `background/demo-space.ts` keeps the space there exactly while `tutorialStep` is set.
  Ending it must never lose a user's tab: only tabs still on a demo page go, others move
  to the space the user came from. Chrome: `showDemoSpace` / `dropDemoSpace` in the
  reducer. Zen: discarded tabs with a label, as Zen calls them "New Tab" otherwise; a
  space without a selected tab shows Deck's home page, so the overlay stays shut there.
- "No more double tabs" opens a real link (`message` on the step, `openLink` in
  `background/tab-opened.ts`), so Deck's own reuse code answers it. Typed todos made since
  the tour started show in it; the one it has the user type goes again at the end.
- Texts never write out a key the user can change: `{search}`, `{nextSpace}` and so on
  (`model/keys.ts`) become the key that is set, or the default. Zen's own keys for spaces
  come from the experiment (`getSpaceShortcuts`).
- Its issues and requests are real ones of shadcn-ui/ui. Their labels are put in
  `forgeLabels` at the start (the tabs are unloaded) and taken out at the end.
- No folder in it may be called Space: the user found that confusing next to spaces.
- Known gap: wiping the extension's data during the tour leaves the space in Zen.
- The highlight is blue (`packages/ui/src/hardware/tour.css`): red marks the tab on screen.
- Popups sit next to the ring (`placeNear`) without covering it or the names of the tabs
  around it. The user refused both covering the list and a fixed corner.
- The popup stays hidden until what it points at is there and still (about 0.1 s), or it
  jumps there from a corner. `verify:tutorial` looks at its place in every frame.
- Deck hides the row buttons on the tab on screen; the guide sets `data-keep` on its row.
- Opening a tab at the step "open" takes the search away. That step has `opened`: a text
  for right after it, stored as `open/opened`. Chrome Deck shows it in a popup under the
  toolbar button (the user's idea) and a search that opens then goes on; Zen may not open
  popups by itself, so its search comes back over the tab. `background/tab-opened.ts`.
- That popup keeps the keyboard while it is open, also after Alt+F. `toggleOmnibar` closes
  it first (`apps/chrome-deck/features/tutorial/popup.ts`). Playwright fakes focus, so a
  check of `document.hasFocus()` there proves nothing.
- `verify:tutorial` runs each step of Chrome Deck. Deck drops an empty New Tab page once
  another tab is on screen, so a tour on it goes on in the next one.
- It ends on the settings page (`place: "settings"`): the search and the panel only say how
  to get there (`ELSEWHERE`), and Settings has Finish and stays open. Zen: a popup window in
  front used to be taken for the browser window, without spaces (`mostRecentMainWindow`).
- **Unverified:** the whole tour in Zen by hand. `verify:zen` checks its space, the keys, and
  about ten of the steps.
- Copy link is no longer a complexity switch (Quick actions decides, on by
  default, so Simple has it too), and Fullscreen overlay is a group of its own.

## Chrome Deck: Alt+F lists every space (2026-12-29)

The previous overlay still hid other spaces until you typed (`browseActiveSpace`),
and kept the space bar in Alt+F. That was not how it should feel.

- **Alt+F** lists every Deck tab, each row naming its space (`workspaceName`).
  `CHROME_SEARCH_INTERACTION` has `browseActiveSpace: false` and
  `spaceSwitcher: false` (no icon bar, no + space in the overlay). Picking a
  tab still `open`s it and `showSpace`s that window.
- **Side panel** is unchanged: `getTabs` is the current space, with the space bar.

Gotcha: do not turn `browseActiveSpace` on for Chrome search again. Zen still
filters the empty overlay to the space you are in.

## Export, import and settings sync, both apps (2026-12-31)

- The user wanted both: a file for different accounts, `storage.sync` within one.
  Sync is off by default, as the privacy policy says data stays in the browser.
- Sync covers display settings, quick actions (with their Lucide drawings) and tags.
  When both sides changed, the account wins; tags are merged for a browser that joins.
- The settings page now follows `displaySettings` changed elsewhere (both apps). It
  ignores its own saves coming back, or a moving slider would jump.
- Zen Deck syncs space themes too, by space id. Its file has no spaces or tabs: Zen
  1.28b syncs those itself (`services.sync.engine.spaces`, off by default; normal tabs
  with `zen.spaces-sync.normal-tabs`). Read in its code; its docs do not mention it.
- **Unverified:** real sync between two computers, in either app, and that Zen gives a
  space the same id on both. `verify:backup` and `verify:zen` only play the account by
  writing `storage.sync` themselves.

## Chrome Deck: duplicate shortcut, and split view (2026-12-31)

- `8-duplicate-tab`, Alt+Shift+D, bound by hand like the others: Chrome's four suggested
  keys are used up. The user wants more shortcuts; which ones is not said yet.
- **Split view** follows Zen's sidebar, but not its hold (middle 20% of a row, 500 ms):
  the user found that hard to hit. The place opens at once over the middle half, as the
  essentials slot does, and stays open a bit further out. The half decides the side.
  Not on essentials or a tab already split. Chrome needs the two side by side on its
  strip and same window, so Deck moves the right one; no API for the width.
- Chrome ends a split when a half moves, closes or unloads. Only `splitViewId: -1` on a
  tab whose other half is still in the window counts as the user separating them.
- Alt+F lists the two halves as ordinary rows; not asked for there.
- The user wants one half to drag out by itself, and a button instead of a menu item to
  separate. The pair moves as one by its button or edge.
- **Unverified:** what Chrome restores of a split after a restart. Opening the pair splits it again.

## Chrome MCP: connecting (2026-12-31)

- Calls take a few milliseconds; the wait was the connection. Chrome closed the
  offscreen document after 30 seconds without sound (its only reason was
  `AUDIO_PLAYBACK`), cutting the socket until the one-minute alarm. It now also has
  `WORKERS`: keep a reason without a time limit there. On top of that, finding a new
  server took up to 30 seconds of backoff. The extension now looks every second with a plain request
  (`bridge-client.ts`; Chrome delays WebSockets after repeated failures) and only
  backs off from a server that refuses it. Its timer runs in a worker: Chrome runs a
  hidden page's own timers once a minute after five minutes. The server holds the first calls up to 8
  seconds (`waitForChrome`).
- `chrome_open_tab` needs only a URL. `chrome_apply_patch` follows Deck's own model:
  no `hostOverrides`, unknown fields refused.
- **No token since 2026-12-31** (user's choice, no migration): the server accepts only
  the origin of `CHROME_DECK_EXTENSION_ID`; bridge protocol 2, so extension and server
  must both be new. A switch (`mcpBridgeEnabled`) turns it on. The first Chrome Deck to
  connect stays; a second profile waits.
- `pnpm verify:mcp` runs on port 47654 from `.output/chrome-mv3-verify`. Never point a
  test at 47653: it would drive the user's own Deck.
- Several MCP clients share one connection (`packages/mcp-bridge/src/shared-link.ts`): the
  first server owns the port, later ones join it and pass calls on; when the owner
  exits they race for the port. Replaced the old "newest server takes the port".
  A server from before this does not share, so restart old sessions after an update.
- An agent's tab is a `newTab` reducer event, not a bare `tabs.create`: that one went
  through "Reuse tab" and took over an unloaded pin with the same page (2026-12-31).
- `*_get_space_icon` and `*_set_space_icon` (Chrome protocol 3, Zen 12). A reference
  only names a drawing, so the drawing travels with it (`icon-transfer.ts`): Chrome Deck
  keeps the path of a `zen:` icon in `zenIcons`. The servers hold Lucide's drawings.
- **Zen Deck has all of it too**: the switch, the looking, sharing
  and `zen_open_tab`, through the shared `packages/mcp-bridge`. The one difference:
  Firefox's extension origins are random per install, so the server accepts any
  extension that says it is Zen Deck. Zen users have to turn the switch on again.

## Chrome Deck: folders like Zen's (2026-12-31)

- Folders nest (`parentId`, five deep). Tabs and folders share one order per list:
  `state.tabs` orders the tabs, `state.order` says where the folders go between them, and
  `settleOrder` repairs it after every event (`deck-state/model/order.ts`). Place anything
  with the `place` event (`placeDeckItems`), not by touching `order`.
- The side panel and Chrome Deck's search draw the same tree and drop by the same rules
  (`packages/deck` `tab-list/model/{tree,tree-drop}.ts`). The search gets every space's
  folders in the snapshot (`folders`) and its requests name the space (`spaceId`).
- Zen Deck sends no `folders`: its search keeps the flat rules (`tab-list/model/drop.ts`)
  and lists folders after the loose pins. Do not send `arrangeDeckTabs` from a list with
  several spaces: Deck puts every tab it names in one space. The search did until
  2026-12-31, so one drag pulled the other spaces' loose tabs along.
- Sizes and colours come from Zen's CSS; Zen's code is MPL, so the folder icon is our own.
  Unlike Zen, folders are allowed below the divider.
- MCP protocol 4: `parentId` on folders, `chrome_move_tab` takes `id` and `targetId`, tab
  or folder. Extension and server must both be new.
- Deck never closes a window (2026-12-31): the adapter opens a New Tab before it removes a
  window's last tab (`windowEndingWith`), and `olderNewTabs` lets a New Tab page replace
  only earlier ones. Two made together used to remove each other, closing the window.
- **New tab in folder**: a New Tab page is no Deck tab yet, so `session.newTabFolders`
  remembers its folder until its first page is adopted (`adopt`). `openUrl` from such a
  page loads in it instead of a new tab, or the folder would be lost.
- **A command on several tabs is one message** (`openTabs`, `groupTabs`,
  `moveTabsToNamedSpace`, with `deckTabIds`). Never loop over tabs in the search: the first
  tab to show hides or closes that page. `pnpm verify:commands` runs each on one tab
  (`verify-commands.mjs`), then with `*` from the real overlay (`verify-commands-many.mjs`).

## State

- **Runbook Phase 0 done for `feature/monorepo`** (pushed): updater
  fallback, release scripts (Chrome Deck tags `chrome-deck@X.Y.Z`, never
  repo-wide Latest), two-word name sweep, and the docs overhaul (Browser
  Deck root README with both logos, Zen Deck and Chrome Deck READMEs, twin
  release notes, Chrome Deck GIFs in `apps/chrome-deck/docs/gifs/`).
  `pnpm check` green.
- **Released and renamed 2026-12-16 (runbook Phases 1–4 done):** Zen Deck 5.6.1, then
  Chrome Deck 1.0.0 (`chrome-deck@1.0.0`, full release, not Latest) and
  Zen Deck 5.7.0 (`v5.7.0`, **Latest**) together. Both 5.7.0 and Chrome
  Deck 1.0.0 are built from the merge commit `2d3804e`, which joined `main`
  and `v5.6.1` into the monorepo. Checked live: 5.6.0 and 5.6.1 update
  rules both pick 5.7.0; `releases/latest/download/zen-deck-mcp.mjs` serves
  5.7.0's server.
- **Releasing:** the versions in both `package.json` files are already raised. From `main`:
  `pnpm release 1.1.0 --full --title … --notes-file …` in `apps/chrome-deck` and
  `pnpm release 5.8.0 --title … --notes-file …` in `apps/zen-deck` (the scripts accept a
  version that is already set). Titles: Chrome Deck "The deck is
  stacked" (the user's choice), Zen Deck "Every space its own colour".
- **Chrome Web Store:** never published yet. The dashboard has a draft with 1.0.1 (the user,
  2027-01-01), which gets the 1.1.0 package: the first version in the store. Steps in
  `store/listing.md`. Expected extension id
  `fbfagdcgnkmanphipeceofighmnmdgee` (from the dashboard's public key). The
  publisher id is still needed for automatic uploads.
- **Our builds carry that key since 2026-12-30** (`shared/extension-key.ts`), so an unpacked build has the store's id. The user chose this
  without export/import: their copy starts as an **empty** Deck once. GitHub
  zips have the key too, `pnpm zip:store` makes the upload without it. Whether it
  stops the lost shortcuts is not confirmed.
- **Only the user can check:** single-tab HTTPS with a trusted certificate in
  real Chrome on Windows (`site/chrome-deck/host-overrides.md` sentence "has not been confirmed yet" goes
  when it works), and a drag by mouse in real Zen.
- **README release links:** GitHub's release search also matches notes,
  so `?q=chrome-deck@` listed Zen Deck 5.7.0 first. Zen Deck links now use
  `releases/latest`, Chrome Deck links `?q=tag%3Achrome-deck%401` (bump at
  2.0). The published 5.7.0 notes keep `?q=v5`, which still shows 5.7.0
  first.
- **5.6.1 shim worktree** (`C:\Users\cokar\AppData\Local\Temp\ZenDeck-main-shim-561`)
  is done: its `main` is now an ancestor of the monorepo `main`; tag
  `v5.6.1` = `2d613d7`. Safe to remove with `git worktree remove` once
  you no longer need it.
- **Backups:** `backup/feature-monorepo-2026-12-16`,
  `backup/main-pre-5.6.1-2026-12-16`. Don't delete blindly.

## Docs (2026-12-25)

- **Documentation site** in `site/` (VitePress; see Docs site in the root
  `AGENTS.md`). Every push to `main`
  that touches it publishes it.
- **READMEs** lead with the full deck, the GitHub and GitLab navigator and the
  complexity slider (the user wants developers first, but usable by anyone; the side
  panel comes after that), then every feature as a list. Keep the README heading
  `Host overrides`: the app (`HelperFacts.tsx`) links to it.
- `apps/zen-deck/docs/recordings/` is new: MP4s for the site, made with
  `node scripts/record-gif.mjs --mp4-only`.
- **Release notes:** one skill for both apps and every release size
  (`.cursor/skills/release-notes`, with a pointer in `.claude/skills`). Notes keep
  one line per paragraph: release pages turn line breaks into `<br>`. The 1.0.1
  file is rewritten; the **published** 1.0.1 release still has the old text until
  `gh release edit chrome-deck@1.0.1 --notes-file …`. 1.1.0 and 5.8.0 follow the
  format too.

## Host overrides in Chrome Deck

Merged into `feature/monorepo` on 2026-12-24, not in `main` or released. Not tied to MCP:
the first version ran the proxy inside `chrome-mcp`; that is gone and the
bridge protocol is unchanged (1).

- **HTTP is native, HTTPS needs `apps/chrome-host-helper`** (Node script,
  shipped inside the extension, installed by the user, started by Chrome).
  Researched: no Chrome extension does HTTPS without an outside program.
- **Permissions:** `proxy` is new, cannot be optional and adds no warning
  (`verify:hosts` checks). `nativeMessaging` does warn, so it is optional and
  asked for in the editor. Store and privacy texts are updated; the privacy
  page has to be live before a store submission with this in it.
- **Installed for real on the user's Windows PC** (release 1; no certificate
  trusted yet). macOS is untested. `status` shows what is installed.
  **Never run install or uninstall there while testing.**
- Fails closed by design: no `DIRECT` fallback in the PAC script.
- **Routes of one tab (2026-12-24).** Kept by Deck
  tab id. Session rules put a random token on the tab's requests; the helper
  (protocol 2) picks the route by it. HTTPS to those hostnames is decrypted in
  the helper with a certificate in the user's own Trusted Root store; Windows
  asks the user. Hostnames only routed for all tabs are still tunnelled.
  Decided by the user: on by default, no flag, and full openness about what
  the helper can read (menu, README, privacy page, store text).
- **Unverified:** that real Chrome accepts that certificate, and that Windows
  shows its question when Chrome started the helper. Only read in Chromium's
  source. `verify:host-tabs` covers the rest with checks off and passes.
- Certificates are Windows only: macOS and Linux need their own
  `SystemTrust` in `apps/chrome-host-helper/src/system-trust.ts`.
- **Bug sweep done (2026-12-24):** B3-B8, C2, C3, C5-C9 and Bookmark tab from
  `.agents/chrome-host-overrides-findings.md`. C10 was not real. Not swept:
  MCP host overrides, and `verify:hosts` on Windows (it would write to the
  registry).
- Raise `HOST_HELPER_RELEASE` when the helper changes and its messages do not.
- Turning the `hosts` setting off stops the routes in Chrome Deck. In Zen Deck
  it still only hides them.
- Bump `HOST_HELPER_PROTOCOL_VERSION` when a message changes: the editor then
  asks users to install the new helper.
- README screenshots do not show the ⇄ button (`CHROME_BASE` in
  `screenshots/scenes.ts` keeps `hosts` off).
- Next: the user confirms the certificate on Windows, then macOS, then the
  notes.

## Spaces: icons, colors, menu (2026-12-24)

- **Icons** (`packages/deck/src/features/icons`): spaces and quick actions
  store a short name (`lucide:rocket`, `image:<id>`, or an emoji). Drawings in
  use are in `savedIcons`, uploads (64 px, at most 100) in `customIcons`; both
  are in Zen Deck's settings backup, Chrome Deck has none.
- **Keep the icon sets out of Zen Deck's content script**: it inlines dynamic
  imports. That is why Chrome Deck hands `SpaceMenu` to `SearchApp`.
- **Colors** (`features/spaces`): a space's `look` beats the theme's Frame and
  Panel colors, in the search and the side panel. The user wants frame and
  panels as one surface, no band behind the space icons (the tabs scroll above
  that row), and no dimming behind the dialog. The menu says **Change theme…**
  and the dialog "Theme of <space>"; it is as tall as its content, and only a
  window shorter than that scrolls (the whole backdrop does).
- The side panel ignores the theme's own colors, as before. Offered to the
  user, not answered.
- **Zen has them too since 5.8.0**, in the search only: looks are in
  `spaceLooks`, `BasicSpaceMenu` has no delete.
  Icons go both ways with Zen (`features/zen/space-icons.ts`); the in-page
  fallback overlay cannot change them (icon data). Zen's list shows
  the active space while nothing is typed; `features/zen/list-requests.ts`
  carries out drags on Zen's own tabs.
- **`pnpm verify:zen`** (in `apps/zen-deck`) runs 25 checks in the real Zen with
  a throwaway profile. Zen's quirks when moving tabs: that app's `AGENTS.md`.
- **Media:** Chrome screenshots, Chrome recordings, Zen screenshots and
  `scripts/record-gif.mjs` can run at the same time (about 3 minutes); the store
  images after the Chrome screenshots. `host-overrides-browser-menu.png` is made
  by hand.
- Left as is: red-tinted rows and Zen's emoji icons are faint on some space
  colours, and `tag:` does not narrow the todos.

## WXT 0.21.5 (2026-12-24)

- Raised in both apps, `packages/deck` and `packages/ui`; no code changed.
  `vite` is a peer now, so each app lists it. Chrome Deck lists `web-ext`, or
  `pnpm dev` no longer opens Chrome.
- **Unverified:** Chrome Deck's `pnpm dev`.
- **Store uploads:** `wxt submit` now speaks Google's API v2 (service
  account). v1.1 refuses new publishers since 2026-12-10 and ends 2027-06-30.
  The first upload is by hand. The user has the
  developer account. `wxt submit init` writes keys
  to `.env.submit`, **not in `.gitignore` yet**.

## Shortcuts lost after a reload (2026-12-24)

- Chrome keeps the keys through every reload tried. Only a build with other
  command ids costs one: Alt+F on Windows, which Chrome does not suggest again.
- What looked like a loss: a search left open during the reload stayed as a
  dead frame with the focus. `overlay-leftover.ts` removes it. Not confirmed
  that this is what the user saw; if it returns, ask whether
  `chrome://extensions/shortcuts` still shows the key.

## Dragging and the current tab (2026-12-24)

- Side panel dragging follows the user's Zen recording. The rules are shared
  with the search: `packages/deck/src/features/tab-list/model/drop.ts`. The
  insertion line is never on the divider, and the divider only exists with
  unpinned tabs. With no essentials, the upper half of the space's name opens
  their slot.
- Alt+F's tab list has the side panel's layout while nothing is typed
  (`DeckTabList`, `sidebarLayout` in `CHROME_SEARCH_INTERACTION`). The user
  called the side panel "perfect": change the search to match it, not the
  other way round. Zen Deck keeps the numbered sections; not decided yet.
- Not in the search: Clear on the divider (Chrome can block `confirm` in the
  overlay's frame), dragging whole folders, and holding a tab on a space icon
  to go there (switching space closes the overlay).
- While searching, rows only drag onto the essentials.
- **Zen, in a folder (2026-12-31):** a row in a folder takes a tab above or below it
  (`inFolder` in `drop.ts` → `placeDeckItems` → `placeInFolder` in
  `features/zen/list-requests.ts`); the folder's heading files it last. Zen Deck still
  cannot drag folders in the search, or drop a tab beside one.
- No NOW text anywhere; the ring marks the current tab.

## Overlay flash (2026-12-24)

- Chrome paints a solid canvas behind a frame whose colour scheme differs from
  its document's. Both say `light dark` now, so both follow the system whatever
  the page declares: the frame in `overlay.content.ts`, the document in
  `popup/index.html`.
- Not a fixed scheme: Chrome gives the framed page the frame's scheme as its
  `prefers-color-scheme`, which turned Deck light on a dark system. Playwright's
  `colorScheme` emulation hides that; test with `colorScheme: null`.
- Not the page's own scheme either: a `<meta name="color-scheme">` does not show
  in CSS.
- The frame is see-through until `load`: an empty one can flash black.

## Duplicate tabs (2026-12-24)

- `duplicateTabs` in both apps: tab menu, Chrome Deck's pick and background
  menus, and the `duplicateTab` quick-action command. One tab opens its copy,
  several copy in the background.
- Chrome Deck copies the Deck row and opens its address (`duplicate` in the
  reducer), so a background copy, an unloaded one and a tab's own host
  overrides work. The cost: no Back history or form contents.
- Zen Deck calls Firefox's `tabs.duplicate`. **Unverified in real Zen**, above
  all what a copy of a pinned or essential tab becomes. Its search has no
  multi-select, so only one tab at a time there.

## Builds (2026-12-24)

- The tracked root `chrome-deck/` build, its zip and `build:chrome-beta` are
  gone. Load `apps/chrome-deck/.output/chrome-mv3` instead. Chrome sees the
  new path as another extension, with its own empty storage.

## Menu density in Chrome Deck (2026-12-24)

- `apps/chrome-deck/shared/ui/menu-density.css` sizes every Chrome Deck
  context menu through `--zs-menu-*`; `packages/ui` keeps the roomy fallbacks
  for Zen Deck. A new entrypoint with menus must import it.
- Search menus follow the display font size, the side panel does not, so
  they only match at the default 14px.
- Checked in the screenshot harness, not in real Chrome; the status, space
  and tag menus were not looked at.

## Reuse tab in Chrome Deck (2026-12-24)

Works for links from other apps and links on pages, in any space, behind the
**Reuse tab** switch (it was ignored before). Needs the new `webNavigation`
permission, which adds no warning (`pnpm verify:reuse` checks). Known limits:
the new tab closes once its page answers, addresses are compared without
their `#` part (as in Zen Deck), and a link that starts Chrome is not covered.

## Naming (must know)

Prose, UI strings, manifest names and MCP messages: **Zen Deck**,
**Chrome Deck**, **Browser Deck**, always two words. Slugs/URLs only:
`zen-deck`, `chrome-deck`, `browser-deck`; the repo slug is `browser-deck`
(formerly `Zen-Deck`). The sweep fixed both manifest names (Zen's had regressed
to "Zendeck"; 5.6.0 shipped "Zen Deck"; Chrome's was "ChromeDeck", which
`apps/chrome-deck/scripts/release.mjs` also checks). Identifiers such as
`listChromeDeckSpaces` were left alone.

**Exception (2026-12-16):** Chrome Deck's manifest `name` is the store name
**TabDeck for Google Chrome™** (`short_name` TabDeck), and user-visible UI
strings say TabDeck: Google's branding rules forbid "Chrome" as an
extension's name. Code, repo, tags, assets and docs stay Chrome Deck.

## Slogans

5.6.1 "Making room for a twin" · 5.7.0 "Two of a kind" · Chrome 1.0.0
"Separated at build" · root README "Two of a kind. One tab deck, dealt
twice." GitHub draft titles still carry the old ones.

## Media and the rename (researched)

- READMEs use **relative paths**: resolved at render time, so they survive
  the rename. GitHub strips `<video>` pointing at repo files (verified via
  the markdown API), so READMEs embed GIFs; MP4s stay for posts.
- Release bodies cannot use relative paths. They use
  `raw.githubusercontent.com/SanderCokart/Zen-Deck/<tag>/…`, which GitHub
  keeps serving after a rename (tested on renamed repos) **as long as no
  repo named `Zen-Deck` is ever created again**. Pinned to tags, so
  deleting `feature/monorepo` cannot break them.
- The 5.7.0 / Chrome Deck 1.0.0 notes reference files (Chrome GIFs) that the
  current tags lack: those 404 until the tags are re-cut.
- READMEs link `SanderCokart/browser-deck`. Published release notes and
  their repo files keep the old slug (history; redirects and old raw URLs
  keep working).

## Remaining, in order

Follow **`.agents/release-runbook.md`** (validated end to end). Phase 0
Phases 0–3 are done (5.6.1, then 5.7.0 with Chrome Deck 1.0.0, `main`
fast-forwarded), and Phase 4 renamed the repo to `browser-deck`
(2026-12-16, verified live). The release chain is complete. 5.6.1 is the compatibility layer for users
who update; staying on 5.6.0 means a manual 5.7.0 install after the
rename, which is accepted (no waiting periods needed). Then:
Chrome Deck 1.1.0 to the Chrome Web Store (see State; its first version there;
steps in `store/listing.md`); Zen Deck's planned move to
`zen-deck@X.Y.Z` tags (steps in root `AGENTS.md`, Releases); Zen's MCP to `apps/zen-mcp`;
optional ports to Zen Deck (by-issue grouping, Pin unpinned, Open all).

Fixed during validation (pushed, tested):

- 5.7.0's update check asked only `browser-deck` (404 until the rename);
  it now falls back to `Zen-Deck` (`fetchReleasesListResponse`). The MCP
  "release page" link uses the legacy name, which redirects later.
- `apps/chrome-deck/scripts/release.mjs` always passes `--latest=false`,
  `--full` included.
- `apps/zen-deck/scripts/release.mjs` finds the previous tag with
  `--match "v[0-9]*"` (it used to find Chrome Deck's tag).

## Gotchas

- `apps/zen-deck/docs/screenshots/dark/host-overrides-browser-menu.png`
  does not exist; those embeds are light-only on purpose.
- Chrome Deck's in-app update check always reports no update
  (`updateStatus()` in its message router); the READMEs no longer promise it.
