import { useResolvedTheme } from "@browser-deck/ui/theme";
import { useDisplaySettings } from "../../search/ui/hooks/useDisplaySettings";
import { themeColorStyle } from "../../settings/model/theme-colors";
import { uiScaleStyle } from "../../settings/model/ui-scale";
import type { TutorialApp } from "../model/steps";
import { GuideKey, tutorialText, withKeys } from "./TutorialGuide";
import { useTutorial } from "./useTutorial";

/**
 * The tutorial under the toolbar button, right after a tab was opened from the search.
 * It does not take the next step itself: a search that opens does, by key or by button.
 */
export function TutorialPopup({
  app,
  onOpenSearch,
  onClose,
}: {
  app: TutorialApp;
  onOpenSearch: () => void;
  onClose: () => void;
}) {
  const { displaySettings, loaded } = useDisplaySettings();
  const theme = useResolvedTheme(displaySettings.theme);
  const tutorial = useTutorial(app, displaySettings);
  const { step } = tutorial;
  const { withShortcuts } = tutorial;
  if (!loaded || !step || !withShortcuts) return null;
  const { title, text } = tutorialText(tutorial, step);
  return (
    <main
      class="zs-chassis flex w-[min(calc(var(--zen-font-size)*27),780px)] flex-col gap-[var(--zen-space-3)] p-[var(--zen-space-5)] font-[family-name:var(--font-title)] text-[length:var(--zen-text-base)] leading-normal text-[var(--zs-ink-1)]"
      data-zen-ui
      data-theme={theme}
      data-testid="zen-tutorial-popup"
      style={{
        ...uiScaleStyle(displaySettings, "popup"),
        colorScheme: theme,
        ...themeColorStyle(theme, displaySettings),
      }}
    >
      <div class="flex items-baseline justify-between gap-[var(--zen-space-3)]">
        <strong class="text-[length:var(--zen-text-md)] font-semibold">{title}</strong>
        <span class="zs-label shrink-0 text-[var(--zs-ink-3)]">
          {tutorial.number} / {tutorial.count}
        </span>
      </div>
      <p class="m-0 text-[var(--zs-ink-2)]">{withKeys(withShortcuts(text))}</p>
      <div class="flex flex-wrap items-center justify-between gap-[var(--zen-space-2)]">
        <GuideKey
          id="stop"
          onClick={() => {
            tutorial.stop();
            onClose();
          }}
        >
          Stop
        </GuideKey>
        <GuideKey id="search" strong onClick={onOpenSearch}>
          Open the search
        </GuideKey>
      </div>
    </main>
  );
}
