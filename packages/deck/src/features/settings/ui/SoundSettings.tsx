import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";
import { Dial } from "@browser-deck/ui/primitives/Dial";
import { Lcd } from "@browser-deck/ui/primitives/Lcd";
import { Module } from "@browser-deck/ui/primitives/Module";
import { Switch } from "@browser-deck/ui/primitives/Switch";
import type { SoundVoice } from "@browser-deck/ui/sound/engine";
import { useSound } from "@browser-deck/ui/sound/SoundContext";
import { TOOLTIP_PRINT_MS, TOOLTIP_PRINT_VOICE } from "@browser-deck/ui/sound/tooltip-print";
import { HintCopy, monoLabelClass, type SettingsModuleProps } from "./settings-bits";

/** One sound as it is heard in use: most are one voice, a key has a press and a release. */
type Notes = readonly (readonly [at: number, voice: SoundVoice])[];

const one = (voice: SoundVoice): Notes => [[0, voice]];
const TOOLTIP_LETTERS = 8;

/** Every sound Deck makes, but for the whoosh: the preview of the transition has that one. */
export const SOUND_TESTS: readonly { label: string; notes: Notes; red?: boolean }[] = [
  {
    label: "Click",
    notes: [
      [0, "down"],
      [90, "up"],
    ],
  },
  {
    label: "Red key",
    notes: [
      [0, "down-primary"],
      [90, "up"],
    ],
    red: true,
  },
  {
    label: "Typing",
    notes: [
      [0, "type"],
      [60, "type-up"],
      [120, "type"],
      [180, "type-up"],
      [240, "type-space"],
      [310, "type-up"],
      [400, "type-big"],
      [460, "type-up"],
    ],
  },
  { label: "Tick", notes: one("tick") },
  { label: "Switch on", notes: one("latch-down") },
  { label: "Switch off", notes: one("latch-up") },
  { label: "Menu", notes: one("open") },
  {
    label: "Tooltip",
    notes: Array.from(
      { length: TOOLTIP_LETTERS },
      (_, index) => [index * TOOLTIP_PRINT_MS, TOOLTIP_PRINT_VOICE] as const,
    ),
  },
  { label: "New todo", notes: one("mark") },
  { label: "Chime", notes: one("success") },
  { label: "Error", notes: one("error") },
];

export function SoundSettings({ settings, onChange }: SettingsModuleProps) {
  const { play } = useSound();
  const soundOff = !settings.soundEnabled;
  const playAll = (notes: Notes) => {
    for (const [at, voice] of notes) {
      if (at === 0) play(voice);
      else setTimeout(() => play(voice), at);
    }
  };
  return (
    <Module title="Sound">
      <div class="flex items-center justify-around gap-[var(--zen-space-4)]">
        <div class="flex flex-col items-center gap-[var(--zen-space-2)] text-center">
          <Dial
            label="Volume"
            data-testid="zen-sound-volume"
            min={0}
            max={1}
            step={0.05}
            disabled={soundOff}
            value={settings.soundVolume}
            valueText={`${Math.round(settings.soundVolume * 100)} percent`}
            onChange={(soundVolume) => onChange({ soundVolume })}
          />
          <Lcd class="zs-readout zs-digits">
            {Math.round(settings.soundVolume * 100)}
            <u>%</u>
          </Lcd>
          <span class={monoLabelClass}>Volume</span>
        </div>
        <Switch
          class="min-w-0 flex-1 flex-col items-start"
          data-testid="zen-sound-enabled"
          showState
          checked={settings.soundEnabled}
          onChange={(soundEnabled) => onChange({ soundEnabled })}
        >
          <HintCopy
            label="Interface sounds"
            hint="Key clicks, latches and chimes while you search, set todos and timers."
          />
        </Switch>
      </div>
      <div class="flex flex-wrap items-center gap-[var(--zen-space-2)]">
        <span class={cn(monoLabelClass, "mr-[var(--zen-space-2)]")}>Test</span>
        {SOUND_TESTS.map(({ label, notes, red }) => (
          <button
            key={label}
            type="button"
            class={cn(settingsKeyClass, red && "zs-key-red !text-white")}
            // It plays its own sound, so the press listener skips it.
            data-own-sound
            data-testid={`zen-sound-test-${label.toLowerCase().replaceAll(" ", "-")}`}
            disabled={soundOff}
            onClick={() => playAll(notes)}
          >
            {label}
          </button>
        ))}
      </div>
    </Module>
  );
}
