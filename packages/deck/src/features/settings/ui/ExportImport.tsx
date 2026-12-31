import { useRef, useState } from "preact/hooks";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { ConfirmWell } from "@browser-deck/ui/primitives/ConfirmWell";
import { FieldText } from "@browser-deck/ui/primitives/Module";
import { exportFileName, type ImportMode } from "../model/settings-file";

export type ExportImportProps = {
  hint: string;
  /** The start of the file's name. */
  fileName: string;
  exportText: (now: Date) => Promise<string>;
  /** Reads a picked file. Throws with a message for the user when it is not one. */
  open: (text: string) => { about: string; hasEverything: boolean };
  /** What "Settings only" does. */
  settingsHint: string;
  /** What "Everything" replaces, asked before it does. */
  everythingWarning: string;
  run: (text: string, mode: ImportMode) => Promise<void>;
};

function download(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The browser can still be asking where to save it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Export and import, for the settings page's Data module. */
export function ExportImport({
  hint,
  fileName,
  exportText,
  open,
  settingsHint,
  everythingWarning,
  run,
}: ExportImportProps) {
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<{ text: string; about: string; hasEverything: boolean }>();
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

  const close = () => {
    setOpened(undefined);
    setConfirming(false);
  };

  const pick = (file: File) =>
    attempt(async () => {
      close();
      const text = await file.text();
      setOpened({ text, ...open(text) });
      return undefined;
    });

  const importAs = (mode: ImportMode) =>
    attempt(async () => {
      await run(opened!.text, mode);
      close();
      return mode === "everything" ? "Everything is imported." : "The settings are imported.";
    });

  return (
    <>
      <FieldText label="Export and import" hint={hint} />
      <div class="flex flex-wrap gap-[var(--zen-space-2)]">
        <button
          type="button"
          class={settingsKeyClass}
          data-testid="zen-export"
          disabled={busy}
          onClick={() =>
            void attempt(async () => {
              const now = new Date();
              download(await exportText(now), exportFileName(fileName, now));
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
            if (file) void pick(file).finally(() => input.current && (input.current.value = ""));
          }}
        />
      </div>
      {opened && !confirming && (
        <div
          class="zs-well flex min-w-0 flex-col gap-[var(--zen-space-3)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-3)] text-[length:var(--zen-text-sm)]"
          data-testid="zen-import-choice"
        >
          <span>{opened.about}</span>
          <span class="text-[var(--zs-ink-3)]">{settingsHint}</span>
          <div class="flex flex-wrap gap-[var(--zen-space-2)]">
            <button
              type="button"
              class={settingsKeyClass}
              data-testid="zen-import-settings"
              disabled={busy}
              onClick={() => void importAs("settings")}
            >
              Settings only
            </button>
            {opened.hasEverything && (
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
            <button type="button" class={settingsKeyClass} disabled={busy} onClick={close}>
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
          message={everythingWarning}
          confirmLabel="Replace everything"
          confirmTestId="zen-import-confirm-yes"
          cancelTestId="zen-import-confirm-no"
          onConfirm={() => {
            if (!busy) void importAs("everything");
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
