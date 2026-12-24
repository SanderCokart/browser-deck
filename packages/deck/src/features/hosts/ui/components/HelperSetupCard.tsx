import { useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { HOST_HELPER_REOPEN_KEY } from "../../../../shared/messaging/host-helper-protocol";
import type { HostHelperSetup } from "../../../../shared/messaging/protocol";
import { TextField } from "@browser-deck/ui/primitives/TextField";
import { helperCommandAt } from "../../model/helper-command";
import { linkButtonClass, primaryButtonClass } from "../lib/styles";
import { HelperFacts } from "./HelperFacts";

export interface HelperSetupCardProps {
  setup: HostHelperSetup;
  /**
   * Set where Chrome's permission prompt cannot show or would close the view (the
   * overlay and toolbar popup): opens the editor in its own window instead.
   */
  onOpenWindow?: (() => void) | undefined;
}

/** Saves a file that ships with the extension to the user's downloads. */
function download(url: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
}

/** Restarts the extension, which can only then use the permission, and returns to the editor. */
async function restartExtension(): Promise<void> {
  await browser.storage.local.set({ [HOST_HELPER_REOPEN_KEY]: true });
  browser.runtime.reload();
}

/** The one-time install that lets routes cover HTTPS in Chrome. */
export function HelperSetupCard({ setup, onOpenWindow }: HelperSetupCardProps) {
  const [refused, setRefused] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const command = savedAt.trim()
    ? helperCommandAt(savedAt, setup.fileName, setup.extensionId)
    : setup.command;

  const allowAndDownload = () => {
    // Asked here, not at install time: Chrome only allows it on a click, and most
    // people never need it.
    browser.permissions
      .request({ permissions: ["nativeMessaging"] })
      .then((granted) => {
        setRefused(!granted);
        if (granted) {
          download(setup.downloadUrl, setup.fileName);
        }
      })
      .catch((error) => debugError("Could not ask for native messaging:", error));
  };

  return (
    <section
      class="zs-well flex flex-col gap-[var(--zen-space-3)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-4)] text-[length:var(--zen-text-sm)]"
      aria-label="Set up HTTPS"
    >
      <p class="m-0">
        {setup.stillWorks ? (
          <>
            <strong>A newer helper is available.</strong> Your routes keep working with the
            installed one. Update it when it suits you.
          </>
        ) : setup.outdated ? (
          <>
            <strong>Update the helper.</strong> The installed one is from another TabDeck version,
            so only <code>http://</code> routes for all tabs work.
          </>
        ) : (
          <>
            <strong>http:// routes for all tabs work now.</strong> Chrome needs a small helper for{" "}
            <code>https://</code>, WebSockets, some dev servers, such as Vite, and routes of a
            single tab. Until you install it, those pages do not load.
          </>
        )}
      </p>
      {onOpenWindow ? (
        <button type="button" class={`${primaryButtonClass} self-start`} onClick={onOpenWindow}>
          Set up HTTPS…
        </button>
      ) : (
        <ol class="m-0 flex list-decimal flex-col gap-[var(--zen-space-3)] pl-[calc(var(--zen-space-6)*1.25)]">
          <li>
            <button type="button" class={primaryButtonClass} onClick={allowAndDownload}>
              Allow and download
            </button>
            {refused && (
              <p class="text-zen-danger m-0" role="alert">
                Chrome did not allow it. Without that permission only http:// is routed, for all
                tabs.
              </p>
            )}
          </li>
          <li>
            Run this in a terminal (PowerShell on Windows). It needs Node.js 20 or newer.
            <code class="block break-all select-all">{command}</code>
            <button
              type="button"
              class={linkButtonClass}
              onClick={() =>
                void navigator.clipboard
                  .writeText(command)
                  .then(() => setCopied(true))
                  .catch((error) => debugError("Could not copy the command:", error))
              }
            >
              {copied ? "Copied" : "Copy command"}
            </button>
            <details class="mt-[var(--zen-space-2)]">
              <summary class="text-zen-subtle cursor-pointer">Saved it somewhere else?</summary>
              <TextField
                class="mt-[var(--zen-space-2)]"
                label="Where the file is"
                type="text"
                spellcheck={false}
                placeholder={setup.fileName}
                value={savedAt}
                onInput={(event) => {
                  setCopied(false);
                  setSavedAt(event.currentTarget.value);
                }}
              />
            </details>
            <HelperFacts />
          </li>
          <li>
            {setup.needsRestart || setup.stillWorks ? (
              <>
                <button
                  type="button"
                  class={primaryButtonClass}
                  onClick={() =>
                    void restartExtension().catch((error) =>
                      debugError("Could not restart the extension:", error),
                    )
                  }
                >
                  Connect
                </button>{" "}
                TabDeck restarts once. Your tabs and spaces stay.
              </>
            ) : (
              "Come back here to connect. Chrome then runs the helper by itself while a route is on."
            )}
          </li>
        </ol>
      )}
    </section>
  );
}
