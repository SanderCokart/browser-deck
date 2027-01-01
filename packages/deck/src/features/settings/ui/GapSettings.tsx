import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";
import { Dial } from "@browser-deck/ui/primitives/Dial";
import { Lcd } from "@browser-deck/ui/primitives/Lcd";
import { Module } from "@browser-deck/ui/primitives/Module";
import { Slider } from "@browser-deck/ui/primitives/Slider";
import { TipHint } from "@browser-deck/ui/primitives/Tooltip";
import { gridsVisible, type SettingsCapabilities } from "../model/complexity";
import { DEFAULT_DISPLAY_SETTINGS, type DisplaySettings } from "../model/display-settings";
import {
  GAP_PADDING_RATIO_STEP,
  GAP_STEP,
  MAX_GAP,
  MAX_GAP_PADDING_RATIO,
  MIN_GAP,
  MIN_GAP_PADDING_RATIO,
  type GapSettingKey,
} from "../model/ui-scale";
import { monoLabelClass, ResetIcon, type SettingsModuleProps } from "./settings-bits";

/** In the order the omnibar lays them out, top to bottom, then the columns. */
const GAP_CONTROLS: readonly {
  key: GapSettingKey;
  /** The accessible name. */
  label: string;
  /** The short label on the module. */
  scope: string;
  hint: string;
  /** Whether what it separates is turned on. */
  used: (settings: DisplaySettings) => boolean;
}[] = [
  {
    key: "spaceGap",
    label: "Between spaces",
    scope: "Spaces",
    hint: "Separates the tiles in the spaces grid.",
    used: gridsVisible,
  },
  {
    key: "essentialGap",
    label: "Between essential tabs",
    scope: "Essentials",
    hint: "Separates the tiles in the essential-tabs grid.",
    used: gridsVisible,
  },
  {
    key: "tabGap",
    label: "Between tabs",
    scope: "Tabs",
    hint: "Separates one tab row from the next, inside folders as well.",
    used: () => true,
  },
  {
    key: "sectionGap",
    label: "Between sections",
    scope: "Sections",
    hint: "Separates the spaces block, the essential-tabs block and the tab list from each other.",
    used: () => true,
  },
  {
    key: "folderGap",
    label: "Between folders",
    scope: "Folders",
    hint: "Separates each folder section from what comes before it.",
    used: (settings) => settings.groupFolders,
  },
  {
    key: "issueGap",
    label: "Between issues and requests",
    scope: "Issues and requests",
    hint: "Separates one entry in the issues and requests column from the next.",
    used: (settings) => settings.forgeTree,
  },
  {
    key: "todoGap",
    label: "Between todos",
    scope: "Todos",
    hint: "Separates one todo-column entry from the next.",
    used: (settings) => settings.todos,
  },
];

/** The ratio as the readout shows it: "1", "0.5", "2.25". */
function formatGapPaddingRatio(ratio: number): string {
  return String(Math.round(ratio * 100) / 100);
}

export function GapSettings({
  settings,
  onChange,
  capabilities,
  onlyUsed = false,
}: SettingsModuleProps & {
  capabilities: SettingsCapabilities;
  /** Leaves out the gaps between things that are turned off. */
  onlyUsed?: boolean;
}) {
  const gapControls = GAP_CONTROLS.filter(
    ({ key, used }) =>
      (capabilities.overlayPinnedSources || (key !== "spaceGap" && key !== "essentialGap")) &&
      (!onlyUsed || used(settings)),
  );
  const gapsAreDefault =
    settings.gapPaddingRatio === DEFAULT_DISPLAY_SETTINGS.gapPaddingRatio &&
    gapControls.every(({ key }) => settings[key] === DEFAULT_DISPLAY_SETTINGS[key]);
  return (
    <Module title="Gaps" wide>
      <p class="m-0 font-[family-name:var(--font-title)] text-[length:var(--zen-text-sm)] text-[var(--zs-ink-3)]">
        Each one sets the space between one kind of neighbour. The ratio splits that space into
        padding on the elements and the gap left between them.
      </p>
      <div class="flex flex-wrap items-start gap-[var(--zen-space-5)]">
        <div class="zs-mod-two min-w-0 flex-[1_1_calc(var(--zen-font-size)*20)]">
          {gapControls.map(({ key, label, scope, hint }) => (
            <TipHint key={key} card text={hint}>
              <div class="flex items-center gap-[var(--zen-space-3)]" key={key}>
                <span class={cn(monoLabelClass, "w-[calc(var(--zen-font-size)*7)] shrink-0")}>
                  {scope}
                </span>
                <Slider
                  class="[--zs-slider-width:calc(var(--zen-font-size)*9.2)]"
                  label={label}
                  data-testid={`zen-${key}`}
                  min={MIN_GAP}
                  max={MAX_GAP}
                  step={GAP_STEP}
                  value={settings[key]}
                  unit="px"
                  onChange={(value) => onChange({ [key]: value })}
                />
              </div>
            </TipHint>
          ))}
          <div class="flex items-center justify-self-end">
            <button
              type="button"
              class={settingsKeyClass}
              disabled={gapsAreDefault}
              onClick={() =>
                onChange({
                  ...Object.fromEntries(
                    GAP_CONTROLS.map(({ key }) => [key, DEFAULT_DISPLAY_SETTINGS[key]]),
                  ),
                  gapPaddingRatio: DEFAULT_DISPLAY_SETTINGS.gapPaddingRatio,
                })
              }
            >
              <ResetIcon class="size-[var(--zen-icon-sm)]" />
              Reset gaps
            </button>
          </div>
        </div>
        <TipHint
          card
          text="Padding to gap. Turn it down for more gap, up for more padding; at 1 each gap is split evenly."
        >
          <div class="flex w-fit flex-col items-center gap-[var(--zen-space-2)] text-center">
            <Dial
              label="Padding to gap ratio"
              data-testid="zen-gapPaddingRatio"
              min={MIN_GAP_PADDING_RATIO}
              max={MAX_GAP_PADDING_RATIO}
              step={GAP_PADDING_RATIO_STEP}
              value={settings.gapPaddingRatio}
              valueText={`${formatGapPaddingRatio(settings.gapPaddingRatio)} to 1`}
              onChange={(gapPaddingRatio) => onChange({ gapPaddingRatio })}
            />
            <Lcd class="zs-readout zs-digits">
              {formatGapPaddingRatio(settings.gapPaddingRatio)}
              <u>:1</u>
            </Lcd>
            <span class={monoLabelClass}>Ratio</span>
          </div>
        </TipHint>
      </div>
    </Module>
  );
}
