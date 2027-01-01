import {
  Onboarding,
  type OnboardingProps,
} from "@browser-deck/deck/features/onboarding/ui/Onboarding";
import { ChromeBridgeSettings } from "@/features/bridge/ui/ChromeBridgeSettings";

/** The first-run setup, with this app's own AI agent settings as its last step. */
export function ChromeOnboarding(props: OnboardingProps) {
  return (
    <Onboarding
      {...props}
      productName="TabDeck"
      agents={(onEnabledChange) => <ChromeBridgeSettings onEnabledChange={onEnabledChange} />}
    />
  );
}
