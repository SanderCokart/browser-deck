import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { FieldText, Module } from "@browser-deck/ui/primitives/Module";
import type { Tutorial } from "./useTutorial";

/** Take the tutorial again. It runs in the search, so this page only starts it. */
export function TutorialSettings({ tutorial }: { tutorial: Tutorial }) {
  return (
    <Module title="Tutorial" wide>
      <div class="flex flex-wrap items-center justify-between gap-[var(--zen-space-4)]">
        <FieldText
          label={
            tutorial.step
              ? `Ready at step ${tutorial.number} of ${tutorial.count}`
              : "A tour of what you have turned on"
          }
          hint={
            tutorial.step?.place === "settings"
              ? "The last step is on this page."
              : tutorial.step
                ? `Open the search to go on: ${tutorial.withShortcuts?.("{search}") ?? ""}${tutorial.app === "chrome" ? ", or a new tab" : ""}.`
                : `${tutorial.count} short steps. Features that are off are left out.`
          }
        />
        <div class="flex gap-[var(--zen-space-2)]">
          {tutorial.step && (
            <button
              type="button"
              class={settingsKeyClass}
              data-testid="zen-tutorial-settings-stop"
              onClick={tutorial.stop}
            >
              Stop
            </button>
          )}
          <button
            type="button"
            class={settingsKeyClass}
            data-testid="zen-tutorial-start"
            onClick={tutorial.start}
          >
            {tutorial.step ? "Start over" : "Take the tutorial"}
          </button>
        </div>
      </div>
    </Module>
  );
}
