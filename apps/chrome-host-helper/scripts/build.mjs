import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/**
 * The helper and its dependencies as one script. Chrome Deck's build ships it
 * inside the extension, so the two always come from the same source.
 */
export async function buildHostHelper() {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL("..", import.meta.url)),
    entryPoints: ["src/main.ts"],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    target: "node20",
    tsconfig: "tsconfig.json",
    logLevel: "warning",
  });
  return result.outputFiles[0].text;
}
