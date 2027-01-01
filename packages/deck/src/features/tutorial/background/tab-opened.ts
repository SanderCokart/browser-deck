import { isOpened, openedAt, TUTORIAL_STEP_KEY } from "../model/progress";
import { TUTORIAL } from "../model/steps";

/** The tab has to come on screen, and the search to leave it, first. */
const SETTLE_MS = 600;

/**
 * Runs when a tab was opened from the search during a tutorial step that goes on there.
 * For a step with a link, `openLink` opens it the way another app does, so that what Deck
 * does next is the real thing.
 */
export function onTutorialTabOpened({
  resume,
  openLink,
}: {
  resume: () => Promise<unknown>;
  openLink: (url: string) => Promise<unknown>;
}): void {
  browser.storage.onChanged.addListener((changes, area) => {
    const stored = changes[TUTORIAL_STEP_KEY]?.newValue;
    if (area !== "local" || !isOpened(stored)) return;
    const link = TUTORIAL.find((step) => openedAt(step.id) === stored)?.message?.url;
    void (async () => {
      if (link) await openLink(link);
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      await resume();
    })().catch((error) => console.warn("[deck] could not go on with the tour", error));
  });
}
