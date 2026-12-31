import { useRef, useState } from "preact/hooks";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { useStoredValue } from "@browser-deck/ui/hooks/useStoredValue";
import { ConfirmWell } from "@browser-deck/ui/primitives/ConfirmWell";
import { FieldText } from "@browser-deck/ui/primitives/Module";
import { Switch } from "@browser-deck/ui/primitives/Switch";
import {
  BACKUP_KEYS,
  backupFileName,
  IMPORT_BACKUP_TYPE,
  parseBackup,
  serializeBackup,
  summarizeBackup,
  type Backup,
  type BackupSummary,
  type ImportBackupMessage,
  type ImportMode,
} from "../model/backup";
import {
  SETTINGS_SYNC_BASE_KEY,
  SETTINGS_SYNC_ENABLED_KEY,
  SETTINGS_SYNC_STATUS_KEY,
  type SyncStatus,
} from "../model/settings-sync";

const count = (number: number, one: string) => `${number} ${one}${number === 1 ? "" : "s"}`;

function describe({ exportedAt }: Backup, { deck, todos, tags }: BackupSummary): string {
  const date = new Date(exportedAt);
  const from = Number.isNaN(date.getTime()) ? "This file" : `Exported ${date.toLocaleString()}`;
  const parts = [
    ...(deck
      ? [count(deck.spaces, "space"), count(deck.folders, "folder"), count(deck.tabs, "tab")]
      : ["settings only"]),
    count(todos, "todo"),
    count(tags, "tag"),
  ];
  return `${from}: ${parts.join(", ")}.`;
}

async function exportBackup(): Promise<void> {
  const now = new Date();
  const text = serializeBackup(await browser.storage.local.get([...BACKUP_KEYS]), now);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFileName(now);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

type Opened = { text: string; about: string; hasDeck: boolean };

function ExportImport() {
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<Opened>();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; failed?: boolean }>();

  const attempt = async (work: () => Promise<string | undefined>) => {
    setBusy(true);
    setNote(undefined);
    try {
      const text = await work();
      if (text) setNote({ text });
    } catch (error) {
      setNote({ text: error instanceof Error ? error.message : String(error), failed: true });
    } finally {
      setBusy(false);
    }
  };

  const open = (file: File) =>
    attempt(async () => {
      setOpened(undefined);
      setConfirming(false);
      const text = await file.text();
      const backup = parseBackup(text);
      const summary = summarizeBackup(backup);
      setOpened({ text, about: describe(backup, summary), hasDeck: summary.deck !== undefined });
      return undefined;
    });

  const run = (mode: ImportMode) =>
    attempt(async () => {
      const message: ImportBackupMessage = { type: IMPORT_BACKUP_TYPE, text: opened!.text, mode };
      const reply = (await browser.runtime.sendMessage(message)) as { error?: string } | undefined;
      if (!reply || reply.error) throw new Error(reply?.error ?? "TabDeck did not answer.");
      setOpened(undefined);
      setConfirming(false);
      return mode === "everything" ? "Everything is imported." : "The settings are imported.";
    });

  return (
    <>
      <FieldText
        label="Export and import"
        hint="One file with your settings, tags, todos, icons, spaces, folders and tabs, for another account or as a backup. It holds the addresses of your tabs, so keep it private."
      />
      <div class="flex flex-wrap gap-[var(--zen-space-2)]">
        <button
          type="button"
          class={settingsKeyClass}
          data-testid="zen-export"
          disabled={busy}
          onClick={() =>
            void attempt(async () => {
              await exportBackup();
              return undefined;
            })
          }
        >
          Export
        </button>
        <button
          type="button"
          class={settingsKeyClass}
          data-testid="zen-import"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          Import…
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          class="hidden"
          aria-label="Export file"
          data-testid="zen-import-file"
          onChange={(event) => {
            const [file] = event.currentTarget.files ?? [];
            // So that the same file can be picked again.
            if (file) void open(file).finally(() => input.current && (input.current.value = ""));
          }}
        />
      </div>
      {opened && !confirming && (
        <div
          class="zs-well flex min-w-0 flex-col gap-[var(--zen-space-3)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-3)] text-[length:var(--zen-text-sm)]"
          data-testid="zen-import-choice"
        >
          <span>{opened.about}</span>
          <span class="text-[var(--zs-ink-3)]">
            "Settings only" replaces your settings here and adds the file's tags and icons. Host
            overrides from the file are added turned off.
          </span>
          <div class="flex flex-wrap gap-[var(--zen-space-2)]">
            <button
              type="button"
              class={settingsKeyClass}
              data-testid="zen-import-settings"
              disabled={busy}
              onClick={() => void run("settings")}
            >
              Settings only
            </button>
            {opened.hasDeck && (
              <button
                type="button"
                class={settingsKeyClass}
                data-testid="zen-import-everything"
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                Everything…
              </button>
            )}
            <button
              type="button"
              class={settingsKeyClass}
              disabled={busy}
              onClick={() => setOpened(undefined)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {opened && confirming && (
        <ConfirmWell
          layout="stack"
          label="Import everything"
          testId="zen-import-confirm"
          message="This replaces all spaces, folders, saved tabs, todos and timers in this browser. Pages you have open stay open. It cannot be undone, so export first if you want to keep what is here."
          confirmLabel="Replace everything"
          confirmTestId="zen-import-confirm-yes"
          cancelTestId="zen-import-confirm-no"
          onConfirm={() => {
            if (!busy) void run("everything");
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
      {note && (
        <span
          class={
            note.failed
              ? "text-zen-danger text-[length:var(--zen-text-sm)]"
              : "text-[length:var(--zen-text-sm)]"
          }
          role="status"
          data-testid="zen-import-note"
        >
          {note.text}
        </span>
      )}
    </>
  );
}

const parseStatus = (raw: unknown): SyncStatus => (raw as SyncStatus | undefined) ?? {};

function SettingsSync() {
  const enabled = useStoredValue(SETTINGS_SYNC_ENABLED_KEY, (raw) => raw === true);
  const status = useStoredValue(SETTINGS_SYNC_STATUS_KEY, parseStatus);
  return (
    <>
      <Switch
        checked={enabled.value}
        disabled={!enabled.loaded}
        data-testid="zen-settingsSync"
        showState
        onChange={(next) => {
          enabled.set(next);
          // Joining again later is a fresh start: the account wins then too.
          if (!next) {
            void browser.storage.local.remove([SETTINGS_SYNC_BASE_KEY, SETTINGS_SYNC_STATUS_KEY]);
          }
        }}
      >
        <FieldText
          label="Sync settings with your Google account"
          hint="Keeps display settings, quick actions and tags the same in every Chrome that uses this account and has this on. Settings already in the account replace the ones here. Tabs, spaces, todos, images and host overrides are not synced. Chrome's own sync has to be on."
        />
      </Switch>
      {enabled.value && status.value.error && (
        <span
          class="text-zen-danger text-[length:var(--zen-text-sm)]"
          role="status"
          data-testid="zen-settingsSync-error"
        >
          {status.value.error}
        </span>
      )}
    </>
  );
}

/** Chrome Deck's own part of the settings page's Data module. */
export function DataSettings() {
  return (
    <>
      <ExportImport />
      <SettingsSync />
    </>
  );
}
