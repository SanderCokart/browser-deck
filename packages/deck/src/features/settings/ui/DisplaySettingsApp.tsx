import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";
import { Module } from "@browser-deck/ui/primitives/Module";
import { keyPressVoice } from "@browser-deck/ui/sound/key-press-voice";
import { SoundProvider, useSoundEngine } from "@browser-deck/ui/sound/SoundContext";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { EMPTY_VIEW, ZEN_TUTORIAL, type TutorialApp } from "../../tutorial/model/steps";
import { TutorialGuide } from "../../tutorial/ui/TutorialGuide";
import { TutorialSettings } from "../../tutorial/ui/TutorialSettings";
import { useTutorial } from "../../tutorial/ui/useTutorial";
import { QuickActionsSettings } from "../../actions/ui/QuickActionsSettings";
import { useDisplaySettings } from "../../search/ui/hooks/useDisplaySettings";
import { sendExtensionMessage } from "../../../shared/messaging/client";
import type { DisplaySettings } from "../model/display-settings";
import { themeColorStyle } from "../model/theme-colors";
import { type SettingsCapabilities, ZEN_SETTINGS_CAPABILITIES } from "../model/complexity";
import { ComplexitySettings } from "./ComplexitySettings";
import { GapSettings } from "./GapSettings";
import { HintCopy } from "./settings-bits";
import { SizeSettings } from "./SizeSettings";
import { SoundSettings } from "./SoundSettings";
import { GroupSwitches, switchGroups } from "./SwitchGroups";
import { ThemeSettings } from "./ThemeSettings";
import { WebSearchSettings } from "./WebSearchSettings";

export type DisplaySettingsAppProps = {
  /** Shown in the spaces/essentials module title and labels. */
  productName?: string;
  /** The Data module's wipe hint. Chrome has no profile backup file. */
  wipeHint?: string;
  /** App-only controls at the top of the Data module. */
  data?: ComponentChildren;
  credits?: ComponentChildren;
  /** App-only modules that need the live settings, such as Zen's MCP bridge. */
  extra?: (settings: DisplaySettings) => ComponentChildren;
  /** Hide controls this app cannot honour. Defaults to Zen's full set. */
  capabilities?: SettingsCapabilities;
  /** Which steps the tutorial has besides those of the settings. */
  tutorialApp?: TutorialApp;
};

const DEFAULT_WIPE_HINT =
  "Clears storage and the profile backup. Uninstalling the add-on does not, so onboarding would not run again.";

export function DisplaySettingsApp({
  productName = "Zen Deck",
  wipeHint = DEFAULT_WIPE_HINT,
  data,
  credits,
  extra,
  capabilities = ZEN_SETTINGS_CAPABILITIES,
  tutorialApp = ZEN_TUTORIAL,
}: DisplaySettingsAppProps = {}) {
  const { displaySettings, loaded, updateDisplaySettings } = useDisplaySettings();
  // Paint nothing until storage answers. The defaults are not the user's
  // settings, so drawing them first flips switches once the real values land.
  // The blank frame follows the system colour scheme (`color-scheme` on html).
  return loaded ? (
    <SettingsPage
      settings={displaySettings}
      updateSettings={updateDisplaySettings}
      productName={productName}
      wipeHint={wipeHint}
      data={data}
      credits={credits}
      extra={extra}
      capabilities={capabilities}
      tutorialApp={tutorialApp}
    />
  ) : null;
}

function SettingsPage({
  settings,
  updateSettings,
  productName,
  wipeHint,
  data,
  credits,
  extra,
  capabilities,
  tutorialApp,
}: {
  settings: DisplaySettings;
  updateSettings: (changes: Partial<DisplaySettings>) => void;
  productName: string;
  wipeHint: string;
  data?: ComponentChildren;
  credits?: ComponentChildren;
  extra?: (settings: DisplaySettings) => ComponentChildren;
  capabilities: SettingsCapabilities;
  tutorialApp: TutorialApp;
}) {
  const theme = useResolvedTheme(settings.theme);
  const tutorial = useTutorial(tutorialApp, settings);
  // The page plays its own interface sounds, from the same settings it edits.
  const sound = useSoundEngine({
    enabled: settings.soundEnabled,
    volume: settings.soundVolume,
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        window.close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Hardware keys are heard going down and up, from one listener for the page.
  const onPointerDown = (event: PointerEvent) => {
    const voice = keyPressVoice(event.target, false);
    if (voice) sound.play(voice);
  };
  const onPointerUp = (event: PointerEvent) => {
    const voice = keyPressVoice(event.target, true);
    if (voice) sound.play(voice);
  };

  return (
    <SoundProvider sound={sound}>
      <main
        class="zs-chassis min-h-screen min-w-0 p-[calc(var(--zen-font-size)*1.7)]"
        data-zen-ui="page"
        data-theme={theme}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        style={{ colorScheme: theme, ...themeColorStyle(theme, settings) }}
      >
        <div class="zs-mod-host mx-auto max-w-[calc(var(--zen-font-size)*60)] min-w-0">
          <header class="px-[var(--zen-space-1)] pb-[calc(var(--zen-font-size)*1.4)]">
            <h1 class="m-0 text-[length:calc(var(--zen-font-size)*2.6)] leading-none font-normal tracking-[-0.02em] uppercase">
              Settings
            </h1>
            <p class="mt-[var(--zen-space-2)] mb-0 text-[length:var(--zen-text-base)] leading-relaxed text-[var(--zs-ink-2)]">
              A module per group. Turn, slide, switch. It saves as you go.
            </p>
          </header>
          <div class="zs-mod-grid">
            <ComplexitySettings
              settings={settings}
              capabilities={capabilities}
              onChange={(flags) => updateSettings(flags)}
            />
            <TutorialSettings tutorial={tutorial} />
            <QuickActionsSettings />
            <ThemeSettings settings={settings} theme={theme} onChange={updateSettings} />
            <SizeSettings settings={settings} onChange={updateSettings} />
            <SoundSettings settings={settings} onChange={updateSettings} />
            <GapSettings
              settings={settings}
              capabilities={capabilities}
              onChange={updateSettings}
            />
            <WebSearchSettings settings={settings} onChange={updateSettings} />
            {switchGroups(productName, capabilities).map((group) => (
              <Module key={group.id} title={group.title}>
                <GroupSwitches group={group} settings={settings} onChange={updateSettings} />
              </Module>
            ))}

            {extra?.(settings)}

            <Module title="Data" wide>
              {data}
              <HintCopy label="Wipe extension data" hint={wipeHint} />
              <WipeExtensionDataButton />
            </Module>

            <Module title="Credits" wide>
              {credits ?? (
                <p class="m-0 text-[length:var(--zen-text-base)] leading-relaxed text-[var(--zs-ink-2)]">
                  {productName} is a fork of{" "}
                  <a
                    class="text-[var(--zs-ink)] underline"
                    href="https://github.com/AntonDobrovinskiy/Zen-Tab-Search"
                  >
                    Anton Dobrovinskiy&apos;s Zen Tab Search
                  </a>
                  , MIT. Look and interface sounds come from{" "}
                  <a
                    class="text-[var(--zs-ink)] underline"
                    href="https://github.com/shuding/spec-01"
                  >
                    Shu Ding&apos;s SPEC-01
                  </a>
                  .
                </p>
              )}
              <p class="m-0 text-[length:var(--zen-text-base)] leading-relaxed text-[var(--zs-ink-2)]">
                If {productName} is useful to you, you can support its development with a small
                contribution.
              </p>
              <a
                class={cn(settingsKeyClass, "self-start")}
                href="https://buymeacoffee.com/sandercokart"
                target="_blank"
                rel="noopener noreferrer"
              >
                Buy me a coffee
              </a>
            </Module>
          </div>
          <div class="mt-[var(--zen-space-4)] flex justify-end">
            <button
              type="button"
              class="zs-key zs-key-red px-[calc(var(--zen-font-size)*1.4)] py-[var(--zen-space-2)] font-[inherit]"
              onClick={() => window.close()}
            >
              Done
            </button>
          </div>
        </div>
        <TutorialGuide tutorial={tutorial} place="settings" view={EMPTY_VIEW} />
      </main>
    </SoundProvider>
  );
}

function WipeExtensionDataButton() {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      class="zs-key zs-key-red self-start px-[calc(var(--zen-font-size)*1.4)] py-[var(--zen-space-2)] font-[inherit]"
      data-testid="zen-wipe-data"
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        void sendExtensionMessage({ type: "resetExtensionData" }).catch((error) =>
          debugError("Could not wipe extension data:", error),
        );
      }}
    >
      {armed ? "Wipe now — cannot be undone" : "Wipe extension data"}
    </button>
  );
}
