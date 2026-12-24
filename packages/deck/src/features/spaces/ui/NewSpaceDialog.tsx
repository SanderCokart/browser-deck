import type { ComponentType } from "preact";
import { useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { cn } from "@browser-deck/ui/cn";
import { sendExtensionMessage } from "../../../shared/messaging/client";
import { DeckIcon } from "../../icons/ui/DeckIcon";
import type { IconPickerProps } from "../../icons/ui/IconPicker";
import { TextPromptDialog } from "../../search/ui/components/TextPromptDialog";
import { clearButtonClass } from "../../search/ui/lib/styles";

/** Names a new space, gives it an icon and creates it; the window switches to it. */
export function NewSpaceDialog({
  count,
  iconPicker: IconPicker,
  onClose,
}: {
  count: number;
  /** Without one the space starts without an icon. */
  iconPicker?: ComponentType<IconPickerProps> | undefined;
  onClose: () => void;
}) {
  const [name, setName] = useState(`Space ${count + 1}`);
  const [icon, setIcon] = useState("");
  const [picking, setPicking] = useState(false);

  if (picking && IconPicker) {
    const done = (next: string) => {
      setIcon(next);
      setPicking(false);
    };
    return (
      <IconPicker
        title="Icon for the new space"
        value={icon || undefined}
        onCancel={() => setPicking(false)}
        onPick={done}
        onClear={icon ? () => done("") : undefined}
      />
    );
  }
  return (
    <TextPromptDialog
      title="New space"
      fieldLabel="Name"
      value={name}
      error={null}
      onChange={setName}
      onCancel={onClose}
      onSubmit={(raw) => {
        const cleaned = raw.trim().replace(/\s+/g, " ");
        onClose();
        if (!cleaned) return;
        void sendExtensionMessage({
          type: "createDeckSpace",
          name: cleaned,
          ...(icon ? { icon } : {}),
        }).catch((error: unknown) => debugError("Could not create the space:", error));
      }}
    >
      {IconPicker && (
        <button
          type="button"
          class={cn(
            clearButtonClass,
            "mt-[var(--zen-space-3)] inline-flex items-center gap-[var(--zen-space-2)] px-[var(--zen-space-3)] py-[var(--zen-space-2)] text-[length:var(--zen-text-md)]",
          )}
          aria-haspopup="dialog"
          data-testid="zen-new-space-icon"
          onClick={() => setPicking(true)}
        >
          {icon && <DeckIcon icon={icon} class="size-[var(--zen-icon-md)]" />}
          {icon ? "Change icon…" : "Choose icon…"}
        </button>
      )}
    </TextPromptDialog>
  );
}
