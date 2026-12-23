import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { install, uninstall, type InstallTarget } from "./install";
import { serve } from "./serve";

const USAGE = `TabDeck host helper: lets host overrides cover HTTPS sites.

  node <this file> install <extension id>   set it up for your user account
  node <this file> uninstall                remove it again

Chrome starts it by itself while a host override is on. For a browser started
with its own --user-data-dir, add --user-data-dir=<folder>.`;

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "user-data-dir": { type: "string" } },
  });
  const [command, extensionId = ""] = positionals;
  const target: InstallTarget = {
    platform: process.platform,
    home: homedir(),
    env: process.env,
    node: process.execPath,
    userDataDir: values["user-data-dir"],
  };
  switch (command) {
    case "serve":
      serve(process.stdin, process.stdout, () => process.exit(0));
      return;
    case "install": {
      const places = install(fileURLToPath(import.meta.url), extensionId, target);
      console.log(
        `Installed. Go back to TabDeck and press Connect if it asks for it.\n\nRegistered in:\n${places.map((place) => `  ${place}`).join("\n")}`,
      );
      return;
    }
    case "uninstall":
      uninstall(target);
      console.log("Removed.");
      return;
    default:
      console.log(USAGE);
      process.exitCode = 1;
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
