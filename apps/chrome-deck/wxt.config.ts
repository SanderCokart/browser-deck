import preact from "@preact/preset-vite";
import tailwindcss from "@tailwindcss/vite";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { defineConfig } from "wxt";
import { manifestCommands } from "./features/shortcuts/commands";

const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

// The search UI's fonts, shipped as plain files. Keep in step with
// packages/ui/src/fonts.css and zen-deck's wxt.config.ts.
const FONT_FILES = [
  { file: "ibm-plex-mono", weights: [400, 500, 600] },
  { file: "inter", weights: [400, 500] },
];

export default defineConfig({
  manifest: {
    name: "Chrome Deck",
    description: "Zen-style tab search and persistent pinned tabs for Chrome.",
    permissions: [
      "tabs",
      "storage",
      // Chrome's icon cache: unloaded tabs keep their site's icon.
      "favicon",
      "contextMenus",
      "search",
      "activeTab",
      "scripting",
      // Copy link in the overlay iframe (item 1.1). The frame also sets
      // allow="clipboard-write"; this covers the toolbar popup.
      "clipboardWrite",
      // `>group` puts tabs in a Chrome tab group, the Chrome stand-in for a folder (item 1.8).
      "tabGroups",
      "bookmarks",
      // Tab timers (item 1.2) and custom todo timers (item 2.3).
      // Chrome drops sub-minute delays.
      "alarms",
      // Tab timer fire (item 1.3) and custom todo timers (item 2.3).
      "notifications",
      // Overlay open/close whoosh: the iframe and host page cannot start
      // Web Audio from Alt+F (no user gesture). Offscreen AUDIO_PLAYBACK can.
      "offscreen",
    ],
    // Worker-side scripting.executeScript on GitHub/GitLab (auto names +
    // target branch) has no user gesture, so activeTab is not enough.
    // Overlay injection stays runtime-registered.
    host_permissions: ["http://*/*", "https://*/*"],
    // The overlay frames the search page inside web pages.
    web_accessible_resources: [{ resources: ["popup.html"], matches: ["<all_urls>"] }],
    // Order, keys and Chrome's limits: features/shortcuts/commands.ts.
    commands: manifestCommands(),
  },
  dev: {
    reloadCommand: false,
  },
  hooks: {
    "build:publicAssets": (_wxt, files) => {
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
