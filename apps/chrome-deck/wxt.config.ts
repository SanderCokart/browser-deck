import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { defineConfig } from "wxt";
import { buildHostHelper } from "chrome-host-helper/build";
import { HOST_HELPER_FILE } from "./features/hosts/model/helper-setup";
import { manifestCommands } from "./features/shortcuts/commands";

const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

// The search UI's fonts, shipped as plain files. Keep in step with
// packages/ui/src/fonts.css and zen-deck's wxt.config.ts.
const FONT_FILES = [
  { file: "ibm-plex-mono", weights: [400, 500, 600] },
  { file: "inter", weights: [400, 500] },
];

/**
 * The Chrome Web Store's public key for this extension, so an unpacked build
 * has the store's id (`fbfagdcgnkmanphipeceofighmnmdgee`) from any folder.
 * Changing it changes the id: Chrome then starts an empty Deck without
 * shortcuts. The store can refuse an upload with a key, so the zip hooks below
 * leave it out of the release.
 */
const STORE_PUBLIC_KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxUhBjWfz1uFOEwmASGODN7EGLzclMSGCix2sjX8Pi7JcYh2BMwWssBPHjyxAup8sMCcKi3lze33unMmKzvWzJzz6jIcYC0BI5YngYeqz9rSm0DMV6cL+5cfD70WfgC/Pxw9By34fNNqn51XsBeC7cBWiKg9H6cAcp5B0GBZGsSNWPtu+GgB7wpGWEGq0gPi99ptEJE1MGCzZi+AlJaiEBtq06pY+zixmXNQwh/LrV4cAlC4SU1lpBXQX5yEPk79RN4YVcN0qGMawgmIg+eaTR6YClmjhK50zaF7iZDvI6/fow6jDrg7C6GIC45zUl5C6lUXLTzuzMVztbi8Ml2zrcwIDAQAB";

/** The built manifest with its key, kept while the zip is made without it. */
let keyedManifest: string | undefined;

export default defineConfig({
  manifest: {
    key: STORE_PUBLIC_KEY,
    // The store name: Google's branding rules forbid "Chrome" as an
    // extension's name, so the listing reads "TabDeck for Google Chrome™".
    // The code, repo, tags and release assets stay Chrome Deck.
    // Store listing, privacy and permission texts: store/listing.md.
    name: "TabDeck for Google Chrome™",
    short_name: "TabDeck",
    description:
      "Zen-style tab manager: spaces, pinned tabs, folders and a fast tab search, kept in a side panel.",
    // storage.session.getKeys (placeholder screenshot sweep) needs Chrome 130.
    minimum_chrome_version: "130",
    permissions: [
      "tabs",
      "storage",
      // Chrome's icon cache: unloaded tabs keep their site's icon.
      "favicon",
      "contextMenus",
      "activeTab",
      "scripting",
      // Copy link in the overlay iframe (item 1.1). The frame also sets
      // allow="clipboard-write"; this covers the toolbar popup.
      "clipboardWrite",
      // `>group` puts tabs in a Chrome tab group, the Chrome stand-in for a folder (item 1.8).
      "tabGroups",
      // Bookmark tab, in the search and the side panel.
      "bookmarks",
      // Tab timers (item 1.2) and custom todo timers (item 2.3).
      // Chrome drops sub-minute delays.
      "alarms",
      // Tab timer fire (item 1.3) and custom todo timers (item 2.3).
      "notifications",
      // Overlay open/close whoosh: the iframe and host page cannot start
      // Web Audio from Alt+F (no user gesture). Offscreen AUDIO_PLAYBACK can.
      "offscreen",
      // Host overrides: a PAC script for the hostnames the user routes. Chrome
      // does not allow this one to be optional. Only set while a route is on.
      "proxy",
      // Host overrides of a single tab: session rules mark that tab's requests
      // for the helper. This variant adds no warning to the host access below.
      "declarativeNetRequestWithHostAccess",
      // "Reuse tab": says whether another app or a page opened a new tab. Adds
      // no warning to `tabs` and the host access below.
      "webNavigation",
    ],
    // Host overrides over HTTPS: talks to the user's own helper program. Asked
    // for when they set that up, because it carries a permission warning, which
    // would turn the extension off for everyone who updates.
    optional_permissions: ["nativeMessaging"],
    // <all_urls>, not just http/https: tabs.captureVisibleTab (an unloaded
    // tab's placeholder screenshot) refuses anything less without a user
    // gesture. Also covers worker-side scripting.executeScript on
    // GitHub/GitLab (auto names + target branch). One entry, so the store
    // sees no duplicates; the overlay's matches equal it.
    host_permissions: ["<all_urls>"],
    // The overlay frames the search page inside web pages.
    web_accessible_resources: [{ resources: ["popup.html"], matches: ["<all_urls>"] }],
    // Order, keys and Chrome's limits: features/shortcuts/commands.ts.
    commands: manifestCommands(),
  },
  dev: {
    reloadCommand: false,
  },
  hooks: {
    // WXT makes `popup.html` the button's popup by its name. The button opens
    // Settings instead; see features/search/toolbar-popup.ts.
    "build:manifestGenerated": (_wxt, manifest) => {
      delete manifest.action?.default_popup;
    },
    // Only the zip goes without the key: the folder keeps it, because it is the
    // one loaded unpacked and must not change id after a `pnpm zip`.
    "zip:extension:start": async (wxt) => {
      const file = join(wxt.config.outDir, "manifest.json");
      keyedManifest = await readFile(file, "utf8");
      const { key: _key, ...manifest } = JSON.parse(keyedManifest);
      await writeFile(file, JSON.stringify(manifest));
    },
    "zip:extension:done": async (wxt) => {
      if (keyedManifest) await writeFile(join(wxt.config.outDir, "manifest.json"), keyedManifest);
    },
    "build:publicAssets": async (_wxt, files) => {
      files.push({ relativeDest: HOST_HELPER_FILE, contents: await buildHostHelper() });
      for (const { file, weights } of FONT_FILES) {
        for (const weight of weights) {
          const name = `${file}-latin-${weight}-normal.woff2`;
          files.push({
            relativeDest: `fonts/${name}`,
            absoluteSrc: resolve(packageDir(`@fontsource/${file}`), "files", name),
          });
        }
      }
    },
  },
  vite: () => ({
    envPrefix: ["VITE_", "WXT_"],
    plugins: [preact({ reactAliasesEnabled: false }), tailwindcss()],
    build: {
      rollupOptions: {
        // Copied in by the hook above, after Vite has processed CSS.
        external: (id: string) => id.startsWith("/fonts/"),
      },
    },
    // Motion's Reorder imports `react`; Preact stands in through compat.
    resolve: {
      alias: {
        react: "preact/compat",
        "react-dom": "preact/compat",
        "react/jsx-runtime": "preact/jsx-runtime",
      },
    },
  }),
});
