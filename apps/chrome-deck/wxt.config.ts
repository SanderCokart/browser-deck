import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { defineConfig } from "wxt";
import { buildHostHelper } from "chrome-host-helper/build";
import { HOST_HELPER_FILE } from "./features/hosts/model/helper-setup";
import { manifestCommands } from "./features/shortcuts/commands";
import { STORE_PUBLIC_KEY } from "./shared/extension-key";

const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

// The search UI's fonts, shipped as plain files. Keep in step with
// packages/ui/src/fonts.css and zen-deck's wxt.config.ts.
const FONT_FILES = [
  { file: "ibm-plex-mono", weights: [400, 500, 600] },
  { file: "inter", weights: [400, 500] },
];

/**
 * Set by the scripts that need another build than the one loaded in daily use,
 * each in its own folder. `store`: without the manifest key, which the Chrome Web
 * Store can refuse in an upload. `verify`: for `pnpm verify:mcp`, on its own port.
 */
const VARIANT = process.env.DECK_BUILD as "store" | "verify" | undefined;

export default defineConfig({
  ...(VARIANT ? { outDirTemplate: `{{browser}}-mv3-${VARIANT}` } : {}),
  ...(VARIANT
    ? { zip: { artifactTemplate: `{{name}}-{{packageVersion}}-{{browser}}-${VARIANT}.zip` } }
    : {}),
  manifest: {
    ...(VARIANT === "store" ? {} : { key: STORE_PUBLIC_KEY }),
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
