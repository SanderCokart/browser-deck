import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";
import { Module } from "@browser-deck/ui/primitives/Module";
import { Slider } from "@browser-deck/ui/primitives/Slider";
import { DEFAULT_DISPLAY_SETTINGS } from "../model/display-settings";
import { MAX_FONT_SIZE, MAX_UI_SCALE, MIN_FONT_SIZE, MIN_UI_SCALE } from "../model/ui-scale";
import { HintCopy, ResetIcon, type SettingsModuleProps } from "./settings-bits";

export function SizeSettings({ settings, onChange }: SettingsModuleProps) {
  const sizesAreDefault =
    settings.fontSize === DEFAULT_DISPLAY_SETTINGS.fontSize &&
    settings.uiScale === DEFAULT_DISPLAY_SETTINGS.uiScale;
  return (
    <Module title="Size">
      <div class="flex flex-col gap-[var(--zen-space-2)]">
        <HintCopy label="Font size" hint="The base text size everything else is derived from." />
        <Slider
          label="Font size"
          data-testid="zen-fontSize"
          min={MIN_FONT_SIZE}
          max={MAX_FONT_SIZE}
          step={1}
          value={settings.fontSize}
          unit="px"
          onChange={(fontSize) => onChange({ fontSize })}
        />
      </div>
      <div class="flex flex-col gap-[var(--zen-space-2)]">
        <HintCopy
          label="Density"
          hint="Padding, gaps, icons and the space and essential-tab tiles."
        />
        <Slider
          label="Density"
          data-testid="zen-uiScale"
          min={MIN_UI_SCALE}
          max={MAX_UI_SCALE}
          step={0.05}
          value={settings.uiScale}
          display={String(Math.round(settings.uiScale * 100))}
          unit="%"
          onChange={(uiScale) => onChange({ uiScale })}
        />
      </div>
      <button
        type="button"
        class={cn(settingsKeyClass, "self-start")}
        disabled={sizesAreDefault}
        onClick={() =>
          onChange({
            fontSize: DEFAULT_DISPLAY_SETTINGS.fontSize,
            uiScale: DEFAULT_DISPLAY_SETTINGS.uiScale,
          })
        }
      >
        <ResetIcon class="size-[var(--zen-icon-sm)]" />
        Reset sizes
      </button>
    </Module>
  );
}
