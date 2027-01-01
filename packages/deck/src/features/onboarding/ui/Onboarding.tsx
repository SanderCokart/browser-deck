import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import { cn } from "@browser-deck/ui/cn";
import { Module } from "@browser-deck/ui/primitives/Module";
import { useResolvedTheme } from "@browser-deck/ui/theme";
import { QUICK_ACTIONS_STORAGE_KEY } from "../../actions/model/quick-actions";
import { QuickActionsSettings } from "../../actions/ui/QuickActionsSettings";
import { tabActionFlags, type SettingsCapabilities } from "../../settings/model/complexity";
import type { DisplaySettings } from "../../settings/model/display-settings";
import { ComplexitySettings } from "../../settings/ui/ComplexitySettings";
import { GapSettings } from "../../settings/ui/GapSettings";
import { monoLabelClass } from "../../settings/ui/settings-bits";
import { SizeSettings } from "../../settings/ui/SizeSettings";
import { SoundSettings } from "../../settings/ui/SoundSettings";
import { GroupSwitches, switchGroups } from "../../settings/ui/SwitchGroups";
import { ThemeSettings } from "../../settings/ui/ThemeSettings";
import { withKeys } from "../../tutorial/ui/TutorialGuide";
import { BRIDGE_ENABLED_STORAGE_KEY } from "../../../shared/messaging/bridge-protocol";
import { SETUP_STEPS, type SetupStepId } from "../model/steps";
import { DemoDeck } from "./DemoDeck";

/** What the search hands the setup it shows (`SearchAppProps.onboarding`). */
export interface OnboardingProps {
  step: SetupStepId;
  settings: DisplaySettings;
  onChange: (changes: Partial<DisplaySettings>) => void;
  capabilities: SettingsCapabilities;
  /** What the app already did on install, shown above the first step. */
  intro?: string | undefined;
  /** Closes and opens the deck this is in. */
  onPreviewTransition: () => void;
  onGo: (by: 1 | -1) => void;
  /** After the last step, or left before that. */
  onFinish: (how: "done" | "left") => void;
}

/** What a step can change besides the settings; skipping it puts all of it back. */
const STEP_KEYS = [QUICK_ACTIONS_STORAGE_KEY, BRIDGE_ENABLED_STORAGE_KEY];

/**
 * The first-run setup, a step at a time. What it changes is saved and shown at once, so
 * the deck around it is the preview.
 */
export function Onboarding(
  props: OnboardingProps & {
    productName: string;
    /** The app's own module to connect an AI agent. */
    agents: (onEnabledChange: (enabled: boolean) => void) => ComponentChildren;
  },
) {
  const { step: id, settings, intro, onChange, onGo, onFinish } = props;
  const at = SETUP_STEPS.findIndex((step) => step.id === id);
  const { title, text } = SETUP_STEPS[at]!;
  const last = at === SETUP_STEPS.length - 1;

  const atStart = useRef<Promise<Record<string, unknown>>>();
  const settingsAtStart = useRef(settings);
  useEffect(() => {
    settingsAtStart.current = settings;
    atStart.current = browser.storage.local.get(STEP_KEYS);
  }, [id]);

  const next = () => (last ? onFinish("done") : onGo(1));
  const skip = async () => {
    onChange(settingsAtStart.current);
    try {
      const before = (await atStart.current) ?? {};
      const added = STEP_KEYS.filter((key) => before[key] === undefined);
      if (Object.keys(before).length > 0) await browser.storage.local.set(before);
      if (added.length > 0) await browser.storage.local.remove(added);
    } catch (error) {
      debugError("Could not put back what the step changed:", error);
    }
    next();
  };

  return (
    <div
      class="zs-setup flex min-h-0 flex-1 cursor-auto flex-col gap-[var(--zen-space-4)] font-[family-name:var(--font-title)]"
      data-testid="zen-setup"
      data-step={id}
    >
      <header class="flex shrink-0 flex-col gap-[var(--zen-space-2)]">
        <div class="flex items-center gap-[var(--zen-space-4)]">
          <div class="flex min-w-0 flex-1 gap-[var(--zen-space-1)]" aria-hidden="true">
            {SETUP_STEPS.map((step, index) => (
              <span
                key={step.id}
                class={cn(
                  "h-[4px] min-w-0 flex-1 rounded-full",
                  index <= at ? "bg-[var(--zs-red)]" : "bg-[var(--zs-line-strong)]",
                )}
              />
            ))}
          </div>
          <span class="zs-label shrink-0 !text-[var(--zs-ink-3)]">
            {at + 1} / {SETUP_STEPS.length}
          </span>
        </div>
        <h2
          class="m-0 text-[length:var(--zen-text-lg)] leading-tight font-semibold"
          aria-live="polite"
        >
          {title}
        </h2>
        <p class="m-0 text-[length:var(--zen-text-base)] leading-relaxed text-[var(--zs-ink-2)]">
          {withKeys(text)}
        </p>
        {at === 0 && intro && (
          <p
            class="m-0 text-[length:var(--zen-text-sm)] leading-relaxed text-[var(--zs-ink-3)]"
            data-testid="zen-setup-intro"
          >
            {intro}
          </p>
        )}
      </header>
      {/* Keyed, so each step starts at its top with its own state. */}
      <StepBody key={id} {...props} />
      <footer class="flex shrink-0 flex-wrap items-center gap-[var(--zen-space-2)]">
        <StepKey id="exit" onClick={() => onFinish("left")}>
          Skip setup
        </StepKey>
        <span class="flex-1" />
        {at > 0 && (
          <StepKey id="back" onClick={() => onGo(-1)}>
            Back
          </StepKey>
        )}
        <StepKey id="skip" onClick={() => void skip()}>
          Skip this step
        </StepKey>
        <StepKey id="next" strong onClick={next}>
          {last ? "Finish" : "Next"}
        </StepKey>
      </footer>
    </div>
  );
}

function StepBody({
  step,
  settings,
  onChange,
  onPreviewTransition,
  capabilities,
  productName,
  agents,
}: Parameters<typeof Onboarding>[0]) {
  const theme = useResolvedTheme(settings.theme);
  /** As the step started: turning a switch off must not take it away. */
  const [before] = useState(settings);
  const module = { settings, onChange };
  const demo = (
    <DemoDeck
      settings={settings}
      theme={theme}
      capabilities={capabilities}
      showBoxes={step === "gaps"}
      class="min-h-[calc(var(--zen-font-size)*20)] flex-[999_1_calc(var(--zen-font-size)*26)] self-stretch"
    />
  );
  const beside = (controls: ComponentChildren) => (
    <div class="flex min-h-0 flex-1 flex-wrap gap-[var(--zen-space-4)] overflow-y-auto">
      <div class="zs-mod-host max-h-full flex-[1_0_calc(var(--zen-font-size)*30)] overflow-y-auto">
        {controls}
      </div>
      {demo}
    </div>
  );

  if (step === "size") return beside(<SizeSettings {...module} />);
  if (step === "gaps") {
    return beside(<GapSettings {...module} capabilities={capabilities} onlyUsed />);
  }
  return (
    <div class="zen-scroll min-h-0 flex-1 overflow-y-auto pr-[var(--zen-space-2)]">
      <div class="zs-mod-host">
        {step === "complexity" && <ComplexitySettings {...module} capabilities={capabilities} />}
        {step === "theme" && (
          <ThemeSettings
            {...module}
            theme={theme}
            onChange={(changes) => {
              onChange(changes);
              if (changes.openTransition) onPreviewTransition();
            }}
            onPreview={onPreviewTransition}
          />
        )}
        {step === "actions" && <QuickActionsSettings features={tabActionFlags(settings)} />}
        {step === "sound" && <SoundSettings {...module} />}
        {step === "extras" && (
          <Module title="Details" wide>
            <div class="zs-mod-two !gap-y-[var(--zen-space-6)]">
              {switchGroups(productName, capabilities).map(({ id, title, switches }) => {
                const used = switches.filter((item) => item.used(before));
                return (
                  used.length > 0 && (
                    <div key={id} class="flex flex-col gap-[var(--zen-space-3)]">
                      <span class={monoLabelClass}>{title}</span>
                      <GroupSwitches group={{ switches: used }} {...module} showHints />
                    </div>
                  )
                );
              })}
            </div>
          </Module>
        )}
        {step === "agents" &&
          // On, its settings are on the settings page too.
          agents((enabled) => onChange({ mcp: enabled || before.mcp }))}
      </div>
    </div>
  );
}

function StepKey({
  id,
  strong = false,
  onClick,
  children,
}: {
  id: string;
  strong?: boolean;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button
      type="button"
      class={cn(settingsKeyClass, strong && "zs-key-red !text-white")}
      data-testid={`zen-setup-${id}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
