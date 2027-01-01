import { shownKey } from "@browser-deck/deck/features/tutorial/model/keys";
import { ZEN_TUTORIAL, type TutorialApp } from "@browser-deck/deck/features/tutorial/model/steps";
import { getZenTabsApi } from "@/features/zen/api";

/** With Zen's own keys for the spaces, which the user can change in Zen's settings. */
export const zenTutorial: TutorialApp = {
  ...ZEN_TUTORIAL,
  readOwnKeys: async () => {
    const { next, previous } = (await getZenTabsApi()?.getSpaceShortcuts?.()) ?? {};
    return {
      ...(next ? { nextSpace: shownKey(next) } : {}),
      ...(previous ? { previousSpace: shownKey(previous) } : {}),
    };
  },
};
