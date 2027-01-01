import {
  Onboarding,
  type OnboardingProps,
} from "@browser-deck/deck/features/onboarding/ui/Onboarding";
import { BridgeSettings } from "@/features/bridge/ui/BridgeSettings";

/** The first-run setup, with this app's own AI agent settings as its last step. */
export function ZenOnboarding(props: OnboardingProps) {
  return (
    <Onboarding
      {...props}
      productName="Zen Deck"
      agents={(onEnabledChange) => <BridgeSettings onEnabledChange={onEnabledChange} />}
    />
  );
}
