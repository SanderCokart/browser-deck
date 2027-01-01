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
import { DisplaySettingsApp } from "@browser-deck/deck/features/settings/ui/DisplaySettingsApp";
import type { SearchLayout } from "@browser-deck/deck/features/search/ui/types";
import { TimerPopup } from "@browser-deck/deck/features/timers/ui/TimerPopup";
import type { OmnibarView } from "@browser-deck/deck/shared/messaging/protocol";
import { HostOverridesPopup } from "@browser-deck/deck/features/hosts/ui/HostOverridesPopup";
import { IconPicker } from "@browser-deck/deck/features/icons/ui/IconPicker";
import { SpaceMenu } from "@browser-deck/deck/features/spaces/ui/SpaceMenu";
import {
  sendExtensionMessage,
  subscribeToSnapshotChanged,
} from "@browser-deck/deck/shared/messaging/client";
import { TabSidebar } from "@/features/sidebar/ui/TabSidebar";
import { CHROME_REQUIRED_SHORTCUTS } from "@/features/search/required-shortcuts";
import { installBrowserMock } from "@/screenshots/browser-mock";
import { DEMO_HOST_TAB, DEMO_SPACE_IDS } from "@/screenshots/demo-data";
import { displaySettingsFor, sceneFromSearch } from "@/screenshots/scenes";
import { chromeTutorial } from "@/features/tutorial/app";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";
import "@/shared/ui/menu-density.css";
import "@/features/sidebar/ui/sidebar.css";
import "@/screenshots/harness.css";

const scene = sceneFromSearch(window.location.search);
installBrowserMock(displaySettingsFor(scene, window.location.search), scene);
document.documentElement.dataset.harnessScene = scene.id;

type FakeTab = { title: string; color: string; letter: string };

/** What Chrome shows while a space is on screen: its loaded tabs and the page. */
interface FakePage {
  tabs: FakeTab[];
  title: string;
  address: string;
  intro: string;
  section: string;
}

const MAIL_TAB: FakeTab = { title: "Mail — Inbox", color: "#ea4335", letter: "M" };
const WORK_PAGE: FakePage = {
  tabs: [
    MAIL_TAB,
    { title: "Improve tab search", color: "#3b82f6", letter: "I" },
    { title: "Architecture guide", color: "#22c55e", letter: "A" },
  ],
  title: "Architecture guide",
  address: "docs.example.com/zen-deck/architecture",
  intro: "How the deck is put together, and where each piece lives.",
  section: "The tab model",
};
const PAGES: Record<string, FakePage> = {
  [DEMO_SPACE_IDS.personal]: {
    tabs: [
      MAIL_TAB,
      { title: "Weekend hike: the coast path", color: "#22c55e", letter: "W" },
      { title: "Train times to the coast", color: "#eab308", letter: "T" },
    ],
    title: "Weekend hike: the coast path",
    address: "trails.example.com/coast-path",
    intro: "Fourteen kilometers along the cliffs, with a café halfway.",
    section: "Getting there",
  },
  [DEMO_SPACE_IDS.research]: {
    tabs: [
      MAIL_TAB,
      { title: "How people keep their tabs: a survey", color: "#3b82f6", letter: "H" },
      { title: "Interview notes", color: "#f97316", letter: "I" },
    ],
    title: "How people keep their tabs: a survey",
    address: "papers.example.org/tab-survey",
    intro: "Why tabs stay open, and what would let people close them.",
    section: "Method",
  },
};

/** The page of the space on screen, which changes when a recording switches space. */
function useFakePage(): FakePage {
  const [page, setPage] = useState(
    (scene.space && PAGES[DEMO_SPACE_IDS[scene.space]]) ?? WORK_PAGE,
  );
  useEffect(
    () =>
      subscribeToSnapshotChanged(() => {
        void sendExtensionMessage({ type: "getSpaces" }).then((spaces) => {
          const active = spaces.find((space) => space.isActive);
          setPage((active && PAGES[active.id]) ?? WORK_PAGE);
        });
      }),
    [],
  );
  return page;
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
function Article({ page }: { page: FakePage }) {
  return (
    <div class="ccd-article" aria-hidden="true">
      <h1 class="ccd-h1">{page.title}</h1>
      <p class="ccd-sub">{page.intro}</p>
      <div class="ccd-line" style={{ width: "100%" }} />
      <div class="ccd-line" style={{ width: "92%" }} />
      <div class="ccd-line" style={{ width: "97%" }} />
      <div class="ccd-line" style={{ width: "84%" }} />
      <h2 class="ccd-h2">{page.section}</h2>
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

/** Somewhere to paste, to show what Copy links gives. */
function Notes() {
  return (
    <div class="ccd-article">
      <h1 class="ccd-h1">Links for Sam</h1>
      <textarea class="ccd-notes" aria-label="Notes" spellcheck={false} />
    </div>
  );
}

function FakeChrome({
  children,
  page: { tabs, title: activeTitle, address } = WORK_PAGE,
  extensionActive = false,
}: {
  children: ComponentChildren;
  page?: Pick<FakePage, "tabs" | "title" | "address">;
  extensionActive?: boolean;
}) {
  return (
    <div class="ccd">
      <div class="ccd-tabs">
        {tabs.map((tab) => (
          <span
            key={tab.title}
            class="ccd-tab"
            data-active={tab.title === activeTitle || undefined}
            data-harness-tab
          >
            <span class="ccd-tab-icon" style={{ background: tab.color }}>
              {tab.letter}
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
      {...(scene.missingShortcuts ? { requiredShortcuts: CHROME_REQUIRED_SHORTCUTS } : {})}
      playOpenTransitionSound={false}
    />
  );
}

function HarnessApp() {
  const page = useFakePage();
  if (scene.surface === "settings") {
    // The same mount as entrypoints/settings (features/settings/ui/mount).
    return (
      <DisplaySettingsApp
        productName="TabDeck"
        wipeHint="Clears this extension's storage. Uninstalling does not, so onboarding would not run again."
        capabilities={CHROME_SETTINGS_CAPABILITIES}
        tutorialApp={chromeTutorial()}
      />
    );
  }
  if (scene.surface === "timer") {
    return (
      <FakeChrome>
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
      </FakeChrome>
    );
  }
  if (scene.surface === "hosts") {
    return (
      <FakeChrome>
        {/* The editor's window is 680px wide (hosts/background/popup); as high as it needs, so
            the shot has all of it. */}
        <div class="ccd-window" style={{ width: "680px" }} data-harness-card>
          <HostOverridesPopup tabId={DEMO_HOST_TAB} onClose={() => undefined} />
        </div>
      </FakeChrome>
    );
  }
  if (scene.surface === "sidebar") {
    const notes = scene.notes
      ? {
          tabs: [MAIL_TAB, { title: "Notes", color: "#a855f7", letter: "N" }],
          title: "Notes",
          address: "notes.example.com/links-for-sam",
        }
      : undefined;
    return (
      <FakeChrome page={notes ?? page} extensionActive>
        <div class="ccd-page">{notes ? <Notes /> : <Article page={page} />}</div>
        <aside class="ccd-sidepanel" data-harness-sidebar>
          <TabSidebar />
        </aside>
      </FakeChrome>
    );
  }

  const layout = scene.layout ?? "overlay";
  const search = <OverlaySearch layout={layout} initialView={scene.initialView} />;
  if (layout === "popup") {
    return (
      <FakeChrome page={page} extensionActive>
        <div class="ccd-page">
          <Article page={page} />
          <div class="ccd-popup" data-harness-popup>
            {search}
          </div>
        </div>
      </FakeChrome>
    );
  }
  if (layout === "newtab") {
    return (
      <FakeChrome
        page={{
          tabs: [{ title: "New Tab", color: "#5f6368", letter: "N" }],
          title: "New Tab",
          address: "Search Google or type a URL",
        }}
      >
        <div class="ccd-page">{search}</div>
      </FakeChrome>
    );
  }

  return (
    <FakeChrome page={page}>
      <div class="ccd-page">
        <Article page={page} />
        <div class="ccd-overlaywrap">{search}</div>
      </div>
    </FakeChrome>
  );
}

const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing screenshot harness mount.");
}

render(<HarnessApp />, root);
