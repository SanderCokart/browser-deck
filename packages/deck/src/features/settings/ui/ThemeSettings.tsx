import { Dial } from "@browser-deck/ui/primitives/Dial";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";
import { Lcd } from "@browser-deck/ui/primitives/Lcd";
import { Module } from "@browser-deck/ui/primitives/Module";
import { Segmented } from "@browser-deck/ui/primitives/Segmented";
import { Select } from "@browser-deck/ui/primitives/Select";
import { Slider } from "@browser-deck/ui/primitives/Slider";
import type { ResolvedTheme, ThemePreference } from "@browser-deck/ui/theme";
import { TooltipButton } from "../../search/ui/components/TooltipButton";
import {
  AUTO_COLOR,
  AUTO_SWATCH,
  customColor,
  DEFAULT_DISPLAY_SETTINGS,
  MAX_BACKGROUND_OPACITY,
  MAX_OPEN_TRANSITION_MS,
  MIN_BACKGROUND_OPACITY,
  MIN_OPEN_TRANSITION_MS,
  OPEN_TRANSITION_MS_STEP,
  OPEN_TRANSITION_OPTIONS,
  type ThemeColorKey,
} from "../model/display-settings";
import { ColorPickerField } from "./ColorPickerField";
import { monoLabelClass, ResetIcon, type SettingsModuleProps } from "./settings-bits";

const COLOR_SETTINGS: readonly [ThemeColorKey, string, string][] = [
  ["accentColor", "Accent color", "Accent"],
  ["chassisColor", "Frame color", "Frame"],
  ["panelColor", "Panels color", "Panels"],
  ["textColor", "Text color", "Text"],
];

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function ThemeSettings({
  settings,
  theme,
  onChange,
  onPreview,
}: SettingsModuleProps & {
  theme: ResolvedTheme;
  /** Shows how the deck opens; only where there is a deck on screen to show it with. */
  onPreview?: () => void;
}) {
  return (
    <Module title="Theme" wide>
      <div class="flex flex-wrap items-end justify-between gap-[var(--zen-space-4)]">
        <Segmented
          class="min-w-[calc(var(--zen-font-size)*20)]"
          label="Theme"
          options={THEME_OPTIONS}
          value={settings.theme}
          onChange={(next) => onChange({ theme: next })}
        />
        <div class="flex flex-wrap gap-[var(--zen-space-3)]" data-testid="zen-theme-colors">
          {COLOR_SETTINGS.map(([key, label, short]) => {
            const isDefault = settings[key] === AUTO_COLOR;
            return (
              <div class="flex flex-col gap-[var(--zen-space-1)]" key={key}>
                <span class={monoLabelClass}>{short}</span>
                <div class="flex items-center gap-[var(--zen-space-1)]">
                  <ColorPickerField
                    label={label}
                    caption={isDefault ? "AUTO" : settings[key].toUpperCase()}
                    color={customColor(settings[key]) ?? AUTO_SWATCH[theme][key]}
                    onChange={(color) => {
                      // Landing on the theme's own colour is no choice:
                      // keep it auto, so the other theme still gets its own.
                      const isSwatch =
                        color.toLowerCase() === AUTO_SWATCH.light[key] ||
                        color.toLowerCase() === AUTO_SWATCH.dark[key];
                      if (isDefault && isSwatch) return;
                      onChange({ [key]: isSwatch ? AUTO_COLOR : color });
                    }}
                  />
                  <TooltipButton
                    label={`Reset ${label.toLowerCase()}`}
                    tooltip="Reset to default"
                    class="zs-key zs-key-mini flex items-center justify-center text-[var(--zs-ink-2)]"
                    disabled={isDefault}
                    onClick={() => onChange({ [key]: DEFAULT_DISPLAY_SETTINGS[key] })}
                  >
                    <ResetIcon class="size-[var(--zen-icon-md)]" />
                  </TooltipButton>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div class="flex flex-wrap items-start gap-[var(--zen-space-6)]">
        <div class="flex flex-col gap-[var(--zen-space-2)]">
          <span class={monoLabelClass}>Transition</span>
          <Select
            label="Transition"
            data-testid="zen-open-transition"
            options={OPEN_TRANSITION_OPTIONS}
            value={settings.openTransition}
            onChange={(openTransition) => onChange({ openTransition })}
          />
        </div>
        <div class="flex w-fit flex-col items-center gap-[var(--zen-space-2)] text-center">
          <Dial
            label="Open duration"
            data-testid="zen-open-duration"
            min={MIN_OPEN_TRANSITION_MS}
            max={MAX_OPEN_TRANSITION_MS}
            step={OPEN_TRANSITION_MS_STEP}
            value={settings.openTransitionMs}
            valueText={`${settings.openTransitionMs} milliseconds`}
            onChange={(openTransitionMs) => onChange({ openTransitionMs })}
          />
          <Lcd class="zs-readout zs-digits">
            {settings.openTransitionMs}
            <u>ms</u>
          </Lcd>
          <span class={monoLabelClass}>Duration</span>
        </div>
        {onPreview && (
          <button
            type="button"
            class={cn(settingsKeyClass, "self-center")}
            data-testid="zen-open-preview"
            // The transition has its own sound.
            data-own-sound
            onClick={onPreview}
          >
            Preview
          </button>
        )}
      </div>
      <div class="flex flex-col gap-[var(--zen-space-2)]">
        <span class={monoLabelClass}>Opacity</span>
        <Slider
          label="Background opacity"
          data-testid="zen-background-opacity"
          min={MIN_BACKGROUND_OPACITY}
          max={MAX_BACKGROUND_OPACITY}
          step={0.05}
          value={settings.backgroundOpacity}
          display={String(Math.round(settings.backgroundOpacity * 100))}
          unit="%"
          onChange={(backgroundOpacity) => onChange({ backgroundOpacity })}
        />
      </div>
    </Module>
  );
}
