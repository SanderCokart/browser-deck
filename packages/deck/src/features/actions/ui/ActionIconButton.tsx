import { useState } from "preact/hooks";
import { cn } from "@browser-deck/ui/cn";
import { IconPicker } from "../../icons/ui/IconPicker";
import { miniKeyClass } from "../../search/ui/lib/styles";
import { QuickActionIcon } from "./QuickActionIcon";

/** The key that shows a quick action's icon and opens the picker. */
export function ActionIconButton({
  value,
  onChange,
}: {
  value: string;
  onChange: (iconId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class={cn(miniKeyClass, "size-[calc(var(--zen-font-size)*2.286)]")}
        aria-label="Icon"
        aria-haspopup="dialog"
        data-testid="zen-icon-picker-toggle"
        onClick={() => setOpen(true)}
      >
        <QuickActionIcon id={value} class="size-[var(--zen-icon-md)]" />
      </button>
      {open && (
        <IconPicker
          title="Icon"
          value={value}
          onCancel={() => setOpen(false)}
          onPick={(icon) => {
            onChange(icon);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
