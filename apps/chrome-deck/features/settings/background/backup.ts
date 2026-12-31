import { importedSettings } from "@browser-deck/deck/features/settings/model/settings-file";
import { deckReplaceState } from "@/features/deck-state/background/register";
import type { DeckState } from "@/features/deck-state/model/schema";
import {
  BACKUP_KEYS,
  backupDeckState,
  importedContent,
  IMPORT_BACKUP_TYPE,
  parseBackup,
  type ImportBackupMessage,
} from "../model/backup";

export type ImportDeps = {
  local?: Pick<typeof browser.storage.local, "get" | "set">;
  replaceState?: (
    state: DeckState,
    beside: { set: Record<string, unknown>; remove: string[] },
  ) => Promise<void>;
  now?: () => number;
};

/** Everything is checked before the first write, so a bad file changes nothing. */
export async function importBackup(
  { text, mode }: Pick<ImportBackupMessage, "text" | "mode">,
  {
    local = browser.storage.local,
    replaceState = deckReplaceState,
    now = Date.now,
  }: ImportDeps = {},
): Promise<void> {
  const { data } = parseBackup(text);
  const state = mode === "everything" ? backupDeckState(data) : undefined;
  if (mode === "everything" && !state) throw new Error("This file has no spaces and tabs.");
  const { set, routes } = importedSettings(await local.get([...BACKUP_KEYS]), data, mode);
  await local.set({ ...set, ...(routes ? { globalHostOverrides: routes } : {}) });
  if (state) await replaceState(state, importedContent(data, now()));
}

/** Only Deck's own pages may import, not a content script inside a web page. */
const fromOwnPage = (sender: { url?: string }) =>
  sender.url?.startsWith(browser.runtime.getURL("/")) === true;

export function registerBackupImport(): void {
  browser.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
    const message = raw as Partial<ImportBackupMessage> | null;
    if (message?.type !== IMPORT_BACKUP_TYPE || !fromOwnPage(sender)) return false;
    const { text, mode } = message;
    if (typeof text !== "string" || (mode !== "settings" && mode !== "everything")) return false;
    importBackup({ text, mode })
      .then(() => sendResponse({}))
      .catch((error: unknown) =>
        sendResponse({ error: error instanceof Error ? error.message : String(error) }),
      );
    return true;
  });
}
