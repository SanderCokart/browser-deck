import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CertificateStore } from "./certificate-store";
import {
  findInstallation,
  install,
  installDir,
  uninstall,
  uninstallCommand,
  type InstallTarget,
} from "./install";
import { describeInstall, describeStatus, describeUninstall } from "./report";
import { serve } from "./serve";
import { systemTrust } from "./system-trust";

const USAGE = `TabDeck host helper: lets host overrides cover HTTPS sites.

  node <this file> install <extension id>   set it up for your user account
  node <this file> status                   show what is installed, changes nothing
  node <this file> uninstall                remove it again

Chrome starts it by itself while a host override is on.${
  // On Windows every browser looks in the registry, whatever its folder.
  process.platform === "win32"
    ? ""
    : ` For a browser started
with its own --user-data-dir, add --user-data-dir=<folder>.`
}`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "user-data-dir": { type: "string" } },
  });
  const [command, extensionId = ""] = positionals;
  const target: InstallTarget = {
    platform: process.platform,
    home: homedir(),
    env: process.env,
    // Version managers such as fnm run it through a link that is gone after the terminal closes.
    node: realpathSync(process.execPath),
    userDataDir: values["user-data-dir"],
  };
  const certificates = new CertificateStore(
    path.join(installDir(target), "certificates"),
    systemTrust(target.platform),
  );
  switch (command) {
    case "serve":
      serve(process.stdin, process.stdout, certificates, () => process.exit(0));
      return;
    case "install":
      console.log(
        describeInstall(
          install(fileURLToPath(import.meta.url), extensionId, target),
          uninstallCommand(target),
        ),
      );
      return;
    case "status":
      await certificates.refresh();
      console.log(
        describeStatus(findInstallation(target), certificates.list(), uninstallCommand(target)),
      );
      return;
    case "uninstall": {
      // Windows asks about each one, so do this while the helper is still known.
      const trusted = await certificates.removeAll();
      const left = uninstall(target);
      console.log(describeUninstall(left, trusted));
      if (left.files.length + left.registryKeys.length + trusted.length > 0) {
        process.exitCode = 1;
      }
      return;
    }
    default:
      console.log(USAGE);
      process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
