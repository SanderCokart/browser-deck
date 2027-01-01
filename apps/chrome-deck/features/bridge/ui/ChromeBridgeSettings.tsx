import { useEffect, useState } from "preact/hooks";
import "@browser-deck/ui/hardware/field.css";
import {
  cursorInstallUrl,
  mcpConfigFragment,
  MCP_PATH_PLACEHOLDER,
  MCP_SERVER_FILE_NAME,
  chromeMcpServerDownloadUrls,
  chromeMcpServerReleasePageUrl,
} from "@/features/bridge/model/chrome-mcp-install";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { copyText } from "@browser-deck/ui/lib/copy-text";
import { FieldText, Module } from "@browser-deck/ui/primitives/Module";
import { Switch } from "@browser-deck/ui/primitives/Switch";
import { TooltipLegend, useTooltip } from "@browser-deck/ui/primitives/Tooltip";
import {
  CHROME_BRIDGE_ENABLED_STORAGE_KEY,
  CHROME_BRIDGE_PORT,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";

/**
 * The switch for the local MCP server. The server knows Chrome Deck by its
 * extension id, so there is nothing to pair; the background script follows the
 * stored switch.
 */
export function ChromeBridgeSettings({
  onEnabledChange,
}: {
  onEnabledChange?: (enabled: boolean) => void;
} = {}) {
  const [enabled, setEnabled] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [configCopied, setConfigCopied] = useState(false);
  // The extension version whose server failed to download, or undefined.
  const [failedVersion, setFailedVersion] = useState<string | undefined>();
  const { anchor, show, hide, showAfterPause } = useTooltip();
  const [tooltip, setTooltip] = useState("");
  const showTip = (content: string, element: HTMLElement) => {
    setTooltip(content);
    showAfterPause(element);
  };
  const showTipNow = (content: string, element: HTMLElement) => {
    setTooltip(content);
    show(element);
  };
  const hideTip = () => {
    setTooltip("");
    hide();
  };

  useEffect(() => {
    void browser.storage.local
      .get(CHROME_BRIDGE_ENABLED_STORAGE_KEY)
      .then((stored) => setEnabled(stored[CHROME_BRIDGE_ENABLED_STORAGE_KEY] === true))
      .finally(() => setLoaded(true));
  }, []);

  const saveEnabled = (next: boolean) => {
    setEnabled(next);
    onEnabledChange?.(next);
    void browser.storage.local.set({ [CHROME_BRIDGE_ENABLED_STORAGE_KEY]: next });
  };

  const copyConfig = () => {
    void copyText(mcpConfigFragment()).then(() => setConfigCopied(true));
  };

  // Fetched rather than linked, so a missing asset shows an error here instead of
  // replacing this page with GitHub's 404. `<all_urls>` lets the page read it.
  const downloadServer = async () => {
    setFailedVersion(undefined);
    const extensionVersion = browser.runtime.getManifest().version;
    try {
      // Releases from before the browser-deck rename answer under the old
      // repo name; try both until one answers.
      let response: Response | undefined;
      for (const url of chromeMcpServerDownloadUrls(extensionVersion)) {
        response = await fetch(url);
        if (response.ok) {
          break;
        }
      }
      if (!response?.ok) {
        throw new Error(`HTTP ${response?.status ?? "no response"}`);
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = MCP_SERVER_FILE_NAME;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch {
      setFailedVersion(extensionVersion);
    }
  };

  return (
    <Module title="AI agents" meta="MCP" wide>
      <Switch
        checked={enabled}
        disabled={!loaded}
        data-testid="zen-bridgeEnabled"
        showState
        onChange={saveEnabled}
      >
        <FieldText
          label="Let a local MCP server control Chrome"
          hint={`Claude, Cursor and other MCP clients can then read and organise your tabs, folders and spaces through the TabDeck MCP server. It connects only over this computer (127.0.0.1:${CHROME_BRIDGE_PORT}). Web pages and other extensions cannot use it.`}
        />
      </Switch>
      {enabled && (
        <div class="flex flex-col gap-[var(--zen-space-3)]">
          <div class="flex flex-wrap gap-[var(--zen-space-2)]" data-testid="zen-mcpActions">
            <button
              type="button"
              class={settingsKeyClass}
              data-testid="zen-mcpDownload"
              onClick={() => void downloadServer()}
            >
              Download MCP server
            </button>
            <a
              class={settingsKeyClass}
              role="button"
              data-testid="zen-mcpAddToCursor"
              href={cursorInstallUrl()}
              onMouseEnter={(event) =>
                showTip(
                  "Opens Cursor and adds this server. Replace the path placeholder afterwards.",
                  event.currentTarget,
                )
              }
              onMouseLeave={hideTip}
              onFocus={(event) =>
                showTipNow(
                  "Opens Cursor and adds this server. Replace the path placeholder afterwards.",
                  event.currentTarget,
                )
              }
              onBlur={hideTip}
            >
              Add to Cursor
            </a>
            <button
              type="button"
              class={settingsKeyClass}
              data-testid="zen-mcpCopyConfig"
              onMouseEnter={(event) =>
                showTip(
                  "Copies an mcpServers JSON fragment with a placeholder for the path",
                  event.currentTarget,
                )
              }
              onMouseLeave={hideTip}
              onFocus={(event) =>
                showTipNow(
                  "Copies an mcpServers JSON fragment with a placeholder for the path",
                  event.currentTarget,
                )
              }
              onBlur={hideTip}
              onClick={copyConfig}
            >
              {configCopied ? "Copied config" : "Copy MCP config"}
            </button>
          </div>
          {anchor && <TooltipLegend anchor={anchor} content={tooltip} />}
          {failedVersion && (
            <span
              class="text-zen-danger text-[length:var(--zen-text-sm)]"
              data-testid="zen-mcpDownloadFailed"
            >
              Download failed. Get <code>{MCP_SERVER_FILE_NAME}</code> from the{" "}
              <a
                href={chromeMcpServerReleasePageUrl(failedVersion)}
                target="_blank"
                rel="noreferrer"
                class="text-inherit underline"
              >
                v{failedVersion} release
              </a>{" "}
              instead.
            </span>
          )}
          <span class="text-[length:var(--zen-text-sm)] text-[var(--zs-ink-3)]">
            Download the server first, then replace <code>{MCP_PATH_PLACEHOLDER}</code> with the
            path to the saved file. Claude Desktop and Claude Code have no link to add a server, so
            use Copy MCP config and paste it into their config, replacing the path.
          </span>
        </div>
      )}
    </Module>
  );
}
