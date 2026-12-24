import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { CERTIFICATE_ISSUER } from "./certificate";
import { CertificateStore } from "./certificate-store";
import { install, installDir, uninstall, type InstallTarget } from "./install";
import { serve } from "./serve";
import { systemTrust } from "./system-trust";

const USAGE = `TabDeck host helper: lets host overrides cover HTTPS sites.

  node <this file> install <extension id>   set it up for your user account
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
    case "install": {
      const places = install(fileURLToPath(import.meta.url), extensionId, target);
      console.log(
        `Installed. Go back to TabDeck and press Connect if it asks for it.\n\nRegistered in:\n${places.map((place) => `  ${place}`).join("\n")}`,
      );
      return;
    }
    case "uninstall":
      // Windows asks about each one, so do this while the helper is still known.
      await certificates.refresh();
      await certificates.removeUnused().catch(() => {
        console.error(
          "A certificate is still trusted. Remove it in Windows: run certmgr.msc and look for " +
            `"${CERTIFICATE_ISSUER}" under Trusted Root Certification Authorities.`,
        );
      });
      uninstall(target);
      console.log("Removed.");
      return;
    default:
      console.log(USAGE);
      process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
