// Writes the feature list into both READMEs, between the feature markers.
// Run `pnpm docs:features` after changing .vitepress/features.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { featuresFor, PRESETS } from "../.vitepress/features.mjs";

const SITE = "https://sandercokart.github.io/browser-deck";
const START = "<!-- features:start (written by `pnpm docs:features`) -->";
const END = "<!-- features:end -->";

for (const app of ["chrome", "zen"]) {
  const file = new URL(`../../apps/${app}-deck/README.md`, import.meta.url);
  const lines = featuresFor(app).flatMap((group) => [
    `- **${group.title}**`,
    ...group.items.flatMap((item) => [
      `  - [${item.title}](${SITE}/${app}-deck/${item.page})${item.level ? ` _(${PRESETS[item.level].name})_` : ""}: ${item.text}`,
      ...(item.sub.length ? [`    - ${item.sub.join(" · ")}`] : []),
    ]),
  ]);
  const readme = readFileSync(file, "utf8");
  const from = readme.indexOf(START);
  const to = readme.indexOf(END);
  if (from < 0 || to < 0) throw new Error(`No feature markers in ${file.pathname}`);
  writeFileSync(
    file,
    `${readme.slice(0, from + START.length)}\n\n${lines.join("\n")}\n\n${readme.slice(to)}`,
  );
}
