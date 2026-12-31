// The zip to upload to the Chrome Web Store: the release build without the
// manifest key (see DECK_BUILD in wxt.config.ts). GitHub releases use `pnpm zip`.
process.env.DECK_BUILD = "store";
const { zip } = await import("wxt");
await zip();
