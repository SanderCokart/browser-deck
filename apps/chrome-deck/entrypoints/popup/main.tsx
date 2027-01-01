import { render } from "preact";
import { setSenderWindow } from "@browser-deck/deck/shared/messaging/client";
import { useEffect, useState } from "preact/hooks";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import {
  CHROME_SEARCH_INTERACTION,
  CHROME_SETTINGS_CAPABILITIES,
} from "@browser-deck/deck/features/settings/model/complexity";
import { isHideOmnibarMessage } from "@/features/search/overlay-hide";
import { IconPicker } from "@browser-deck/deck/features/icons/ui/IconPicker";
import { SpaceMenu } from "@browser-deck/deck/features/spaces/ui/SpaceMenu";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import { TutorialPopup } from "@browser-deck/deck/features/tutorial/ui/TutorialPopup";
import { askForSearch } from "@/features/tutorial/popup";
import { chromeTutorial } from "@/features/tutorial/app";
import { ChromeOnboarding } from "@/features/onboarding/ChromeOnboarding";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";
import "@/shared/ui/menu-density.css";

/**
 * Zen Deck's search, unchanged. `?overlay` is the in-page frame Alt+F injects
 * (overlay.content.ts), which closes by asking its parent page; otherwise this
 * is the toolbar popup, used where Chrome blocks scripts (chrome://, Web Store,
 * incognito NTP). Deck’s New Tab override is a separate page, not this popup.
 */
const params = new URLSearchParams(location.search);
const inOverlay = params.has("overlay");
/** Only the tour's popup, right after a tab was opened from the search. */
const inTutorial = params.has("tutorial");
const REQUEST_CLOSE = "chrome-deck:request-close";

// Inline scripts are blocked in extension pages, so size the frame here.
// Chrome sizes a toolbar popup to its document, so without an explicit size the
// popup shrinks to its content. 800×600 is Chrome's cap for action popups.
const TOOLBAR_POPUP_WIDTH = "800px";
const TOOLBAR_POPUP_HEIGHT = "600px";

if (inOverlay) {
  for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
    el.style.height = "100%";
    el.style.overflow = "hidden";
  }
} else if (!inTutorial) {
  for (const el of [document.documentElement, document.body, document.getElementById("app")!]) {
    el.style.width = TOOLBAR_POPUP_WIDTH;
    el.style.height = TOOLBAR_POPUP_HEIGHT;
    el.style.overflow = "hidden";
  }
}

function close() {
  if (inOverlay) window.parent.postMessage({ type: "chrome-deck:close" }, "*");
  else window.close();
}

function OverlaySearch() {
  const [hideRequest, setHideRequest] = useState(0);
  useEffect(() => {
    const bumpHide = () => setHideRequest((current) => current + 1);
    const onWindowMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type !== REQUEST_CLOSE) return;
      bumpHide();
    };
    window.addEventListener("message", onWindowMessage);
    return () => window.removeEventListener("message", onWindowMessage);
  }, []);
  return (
    <SearchApp
      onClose={close}
      pageJump={5}
      layout="overlay"
      cache={createSearchSessionCache()}
      reveal={1}
      hideRequest={hideRequest}
      settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
      tutorialApp={chromeTutorial()}
      searchInteraction={CHROME_SEARCH_INTERACTION}
      spaceMenu={SpaceMenu}
      iconPicker={IconPicker}
      onboarding={ChromeOnboarding}
      requiredShortcuts={CHROME_REQUIRED_SHORTCUTS}
      playOpenTransitionSound={false}
    />
  );
}

const root = document.getElementById("app");
if (!root) throw new Error("Missing search app mount.");

// No tab of its own: every request names this page's window.
setSenderWindow(browser.windows.getCurrent().then((window) => window.id));

render(
  inTutorial ? (
    <TutorialPopup
      app={chromeTutorial()}
      onOpenSearch={() => void askForSearch()}
      onClose={close}
    />
  ) : inOverlay ? (
    <OverlaySearch />
  ) : (
    <SearchApp
      onClose={close}
      pageJump={5}
      layout="popup"
      cache={createSearchSessionCache()}
      reveal={1}
      settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
      tutorialApp={chromeTutorial()}
      searchInteraction={CHROME_SEARCH_INTERACTION}
      spaceMenu={SpaceMenu}
      iconPicker={IconPicker}
      onboarding={ChromeOnboarding}
      requiredShortcuts={CHROME_REQUIRED_SHORTCUTS}
    />
  ),
  root,
);

if (!inOverlay) {
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (isHideOmnibarMessage(raw)) close();
  });
}
