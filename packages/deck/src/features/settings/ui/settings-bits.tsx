import { cn } from "@browser-deck/ui/cn";
import { FieldText } from "@browser-deck/ui/primitives/Module";
import { Switch } from "@browser-deck/ui/primitives/Switch";
import { TipHint } from "@browser-deck/ui/primitives/Tooltip";
import type { DisplaySettings } from "../model/display-settings";

/** What every module of display settings takes: on the settings page and in the first-run setup. */
export interface SettingsModuleProps {
  settings: DisplaySettings;
  onChange: (changes: Partial<DisplaySettings>) => void;
}

export const monoLabelClass = "zs-label !font-normal !text-[var(--zs-ink-3)]";

/** A settings label whose explanation lives on a hover card, not under the title. */
export function HintCopy({ label, hint }: { label: string; hint: string }) {
  return (
    <TipHint card text={hint}>
      <FieldText label={label} />
    </TipHint>
  );
}

/** A settings switch whose explanation lives on a hover card, not in the title. */
export function HintSwitch({
  testId,
  checked,
  disabled,
  class: className,
  label,
  hint,
  showHint = false,
  onChange,
}: {
  testId: string;
  checked: boolean;
  disabled?: boolean;
  class?: string;
  label: string;
  hint: string;
  /** Under the title instead: for someone who sees it for the first time. */
  showHint?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Switch
      class={className}
      data-testid={testId}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
    >
      {showHint ? (
        <FieldText label={label} hint={hint} />
      ) : (
        <TipHint card text={hint}>
          <FieldText label={label} />
        </TipHint>
      )}
    </Switch>
  );
}

export function ResetIcon({ class: className }: { class?: string }) {
  return (
    <svg class={cn("zen-icon", className)} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
