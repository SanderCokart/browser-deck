import { render } from "preact";
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import {
  CHROME_SEARCH_INTERACTION,
  CHROME_SETTINGS_CAPABILITIES,
} from "@browser-deck/deck/features/settings/model/complexity";
import type { SearchLayout } from "@browser-deck/deck/features/search/ui/types";
import { TimerPopup } from "@browser-deck/deck/features/timers/ui/TimerPopup";
import type { OmnibarView } from "@browser-deck/deck/shared/messaging/protocol";
import { HostOverridesPopup } from "@browser-deck/deck/features/hosts/ui/HostOverridesPopup";
import { IconPicker } from "@browser-deck/deck/features/icons/ui/IconPicker";
import { SpaceMenu } from "@browser-deck/deck/features/spaces/ui/SpaceMenu";
import { subscribeToSnapshotChanged } from "@browser-deck/deck/shared/messaging/client";
import { TabSidebar } from "@/features/sidebar/ui/TabSidebar";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import { installBrowserMock, type DemoWindow } from "@/screenshots/browser-mock";
import { DEMO_HOST_TAB, demoPage } from "@/screenshots/demo-data";
import { displaySettingsFor, sceneFromSearch } from "@/screenshots/scenes";
import { chromeTutorial } from "@/features/tutorial/app";
import { ChromeOnboarding } from "@/features/onboarding/ChromeOnboarding";
import { ChromeSettings } from "@/features/settings/ui/mount";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";
import "@/shared/ui/menu-density.css";
import "@/features/sidebar/ui/sidebar.css";
import "@/screenshots/harness.css";

const scene = sceneFromSearch(window.location.search);
const { window: demoWindow } = await installBrowserMock(
  displaySettingsFor(scene, window.location.search),
  scene,
);
const firstView = await demoWindow();
document.documentElement.dataset.harnessScene = scene.id;

type StripTab = { title: string; color?: string; icon?: string; active?: boolean };

/** Text for the pages a shot can have on screen; others get a heading and lines. */
const PAGES: Record<string, { intro: string; section: string }> = {
  "https://docs.example.com/zen-deck/architecture": {
    intro: "How the deck is put together, and where each piece lives.",
    section: "The tab model",
  },
  "https://trails.example.com/coast-path": {
    intro: "Fourteen kilometers along the cliffs, with a café halfway.",
    section: "Getting there",
  },
  "https://papers.example.org/tab-survey": {
    intro: "Why tabs stay open, and what would let people close them.",
    section: "Method",
  },
  "https://docs.example.com/roadmap-q1": {
    intro: "What we want to have shipped by the end of March.",
    section: "January",
  },
  "https://docs.example.com/weekly/dec-8": {
    intro: "Who does what this week, and what is in the way.",
    section: "Decisions",
  },
};

/** What Chrome shows, which changes when a recording opens a tab or switches space. */
function useDemoWindow(): DemoWindow {
  const [view, setView] = useState(firstView);
  useEffect(
    () => subscribeToSnapshotChanged(() => void demoWindow().then((next) => setView(next))),
    [],
  );
  return view;
}

function LockIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function DeckGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M3 9h18M9 21V9" />
    </svg>
  );
}

function PuzzleGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <path d="M9 3h6v5a2.5 2.5 0 1 0 0 5v8H9V4a2.5 2.5 0 1 0 0-5z" transform="rotate(90 12 12)" />
    </svg>
  );
}

/** A fake page behind the surface, so a shot reads as Chrome, not a bare page. */
function Article({ url }: { url: string }) {
  const page = PAGES[url];
  return (
    <div class="ccd-article" aria-hidden="true">
      <h1 class="ccd-h1">{demoPage(url).title}</h1>
      {page && <p class="ccd-sub">{page.intro}</p>}
      <div class="ccd-line" style={{ width: "100%" }} />
      <div class="ccd-line" style={{ width: "92%" }} />
      <div class="ccd-line" style={{ width: "97%" }} />
      <div class="ccd-line" style={{ width: "84%" }} />
      {page && <h2 class="ccd-h2">{page.section}</h2>}
      <div class="ccd-line" style={{ width: "95%" }} />
      <div class="ccd-line" style={{ width: "88%" }} />
      <div class="ccd-code">
        <div class="ccd-line" style={{ width: "62%" }} />
        <div class="ccd-line" style={{ width: "81%" }} />
        <div class="ccd-line" style={{ width: "47%" }} />
      </div>
      <div class="ccd-line" style={{ width: "93%" }} />
      <div class="ccd-line" style={{ width: "79%" }} />
    </div>
  );
}

/** What is on screen: one page, or two in Chrome's split view. */
function Pages({ shown }: { shown: readonly string[] }) {
  return (
    <div class="ccd-pages" data-split={shown.length > 1 || undefined} data-harness-pages>
      {shown.map((url) => (
        <Article key={url} url={url} />
      ))}
    </div>
  );
}

/** Somewhere to paste, to show what Copy links gives. */
function Notes() {
  return (
    <div class="ccd-article">
      <h1 class="ccd-h1">Links for Sam</h1>
      <textarea class="ccd-notes" aria-label="Notes" spellcheck={false} />
    </div>
  );
}

function ChromeWindow({
  children,
  tabs,
  address,
  extensionActive = false,
}: {
  children: ComponentChildren;
  tabs: readonly StripTab[];
  address: string;
  extensionActive?: boolean;
}) {
  return (
    <div class="ccd">
      <div class="ccd-tabs">
        {tabs.map((tab) => (
          <span
            key={tab.title}
            class="ccd-tab"
            data-active={tab.active || undefined}
            data-harness-tab
          >
            <span
              class="ccd-tab-icon"
              style={{ background: tab.icon ? `url("${tab.icon}") center / cover` : tab.color }}
            >
              {tab.title.charAt(0)}
            </span>
            <span class="ccd-tab-title">{tab.title}</span>
            <span class="ccd-tab-x">✕</span>
          </span>
        ))}
        <span class="ccd-plus">+</span>
        <span class="ccd-win" aria-hidden="true">
          <span>—</span>
          <span>▢</span>
          <span>✕</span>
        </span>
      </div>
      <div class="ccd-toolbar">
        <span class="ccd-nav">←</span>
        <span class="ccd-nav">→</span>
        <span class="ccd-nav">⟳</span>
        <span class="ccd-address">
          <LockIcon />
          <span>{address}</span>
        </span>
        <span class="ccd-tools" title="Extensions">
          <PuzzleGlyph />
        </span>
        <span class="ccd-tools" data-active={extensionActive || undefined} title="TabDeck">
          <DeckGlyph />
        </span>
        <span class="ccd-avatar" aria-hidden="true" />
      </div>
      <div class="ccd-body">{children}</div>
    </div>
  );
}

function OverlaySearch({
  layout,
  initialView,
}: {
  layout: SearchLayout;
  initialView?: OmnibarView;
}) {
  const [generation, setGeneration] = useState(0);
  return (
    <SearchApp
      key={generation}
      onClose={() => setGeneration((n) => n + 1)}
      pageJump={5}
      layout={layout}
      initialView={initialView}
      cache={createSearchSessionCache()}
      reveal={1}
      settingsCapabilities={CHROME_SETTINGS_CAPABILITIES}
      tutorialApp={chromeTutorial()}
      searchInteraction={CHROME_SEARCH_INTERACTION}
      spaceMenu={SpaceMenu}
      iconPicker={IconPicker}
      onboarding={ChromeOnboarding}
      {...(scene.missingShortcuts ? { requiredShortcuts: CHROME_REQUIRED_SHORTCUTS } : {})}
      playOpenTransitionSound={false}
    />
  );
}

function HarnessApp() {
  const { tabs, shown } = useDemoWindow();
  const window = {
    tabs: tabs.map((tab) => ({ ...tab, active: shown.includes(tab.url) })),
    address: (shown[0] ?? "").replace("https://", ""),
  };
  if (scene.surface === "settings") {
    return <ChromeSettings />;
  }
  if (scene.surface === "timer") {
    return (
      <ChromeWindow {...window}>
        <div class="ccd-page">
          <div
            style={{ display: "flex", height: "100%", justifyContent: "flex-end", padding: "24px" }}
          >
            <div
              style={{
                // The real timer popup window is 920x720 (timers/background/popup).
                width: "920px",
                height: "720px",
                overflow: "hidden",
                borderRadius: "12px",
                border: "1px solid var(--ccd-line)",
                boxShadow: "0 18px 50px rgb(0 0 0 / 35%)",
              }}
              data-harness-card
            >
              <TimerPopup tabId={1} onClose={() => undefined} />
            </div>
          </div>
        </div>
      </ChromeWindow>
    );
  }
  if (scene.surface === "hosts") {
    return (
      <ChromeWindow {...window}>
        {/* The editor's window is 680px wide (hosts/background/popup); as high as it needs, so
            the shot has all of it. */}
        <div class="ccd-window" style={{ width: "680px" }} data-harness-card>
          <HostOverridesPopup tabId={DEMO_HOST_TAB} onClose={() => undefined} />
        </div>
      </ChromeWindow>
    );
  }
  if (scene.surface === "sidebar") {
    const notes = scene.notes === true && {
      tabs: [...window.tabs.slice(0, 1), { title: "Notes", color: "#a855f7", active: true }],
      address: "notes.example.com/links-for-sam",
    };
    return (
      <ChromeWindow {...(notes || window)} extensionActive>
        <div class="ccd-page">{notes ? <Notes /> : <Pages shown={shown} />}</div>
        <aside class="ccd-sidepanel" data-harness-sidebar>
          <TabSidebar />
        </aside>
      </ChromeWindow>
    );
  }

  const layout = scene.layout ?? "overlay";
  const search = <OverlaySearch layout={layout} initialView={scene.initialView} />;
  if (layout === "popup") {
    return (
      <ChromeWindow {...window} extensionActive>
        <div class="ccd-page">
          <Pages shown={shown} />
          <div class="ccd-popup" data-harness-popup>
            {search}
          </div>
        </div>
      </ChromeWindow>
    );
  }
  if (layout === "newtab") {
    return (
      <ChromeWindow
        tabs={[{ title: "New Tab", color: "#5f6368", active: true }]}
        address="Search Google or type a URL"
      >
        <div class="ccd-page">{search}</div>
      </ChromeWindow>
    );
  }

  return (
    <ChromeWindow {...window}>
      <div class="ccd-page">
        <Pages shown={shown} />
        <div class="ccd-overlaywrap">{search}</div>
      </div>
    </ChromeWindow>
  );
}

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing screenshot harness mount.");
}

render(<HarnessApp />, root);
