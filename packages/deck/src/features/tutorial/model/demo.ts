import {
  forgeEntryKeyForUrl,
  type ForgeLabel,
  type StoredForgeLabels,
} from "../../forge/model/forge-labels";
import type { DisplaySettings } from "../../settings/model/display-settings";

/**
 * The space the tour runs in, so every step knows exactly what is on screen. It is made
 * when the tour starts and goes when it ends (`background/demo-space.ts`).
 */
export const DEMO_SPACE = { name: "Tutorial", icon: "🐰" };

export interface DemoTab {
  url: string;
  title: string;
  /** One of the folders below; those tabs are pins. */
  folder?: string;
  pinned?: boolean;
}

const wiki = (title: string, place: Pick<DemoTab, "folder" | "pinned"> = {}): DemoTab => ({
  url: `https://en.wikipedia.org/wiki/${title.replaceAll(" ", "_")}`,
  title: `${title} - Wikipedia`,
  ...place,
});

const ANIMALS = "Animals";
const PLANETS = "Planets";

const PAGES: readonly DemoTab[] = [
  wiki("Capybara", { folder: ANIMALS }),
  wiki("Octopus", { folder: ANIMALS }),
  wiki("Mars", { folder: PLANETS }),
  wiki("Saturn", { folder: PLANETS }),
  wiki("Cheese", { pinned: true }),
  wiki("Rabbit"),
  wiki("Pizza"),
  wiki("Volcano"),
  wiki("Internal combustion engine"),
];

const SHADCN = "https://github.com/shadcn-ui/ui";

/** Real ones, with the labels they have there: unloaded, Deck cannot read those itself. */
const FORGE_PAGES: readonly (DemoTab & { labels: readonly ForgeLabel[] })[] = [
  {
    url: `${SHADCN}/issues/6446`,
    title:
      "[bug]: Shadcn not validating Tailwind CSS installation after Tailwind 4 update · Issue #6446 · shadcn-ui/ui",
    labels: [
      { name: "bug", color: "#d73a4a" },
      { name: "tailwind", color: "#21a251" },
    ],
  },
  {
    url: `${SHADCN}/issues/9400`,
    title: "[bug]: Unable to install combobox component using the CLI · Issue #9400 · shadcn-ui/ui",
    labels: [{ name: "bug", color: "#d73a4a" }],
  },
  {
    url: `${SHADCN}/pull/1279`,
    title:
      "feat(docs): add Laravel install docs by rcrosbourne · Pull Request #1279 · shadcn-ui/ui",
    labels: [
      { name: "documentation", color: "#0075ca" },
      { name: "area: www", color: "#9cfb0f" },
    ],
  },
  {
    url: `${SHADCN}/pull/770`,
    title:
      "feat(cli): add support for custom Tailwind prefix transformer by Bekacru · Pull Request #770 · shadcn-ui/ui",
    labels: [
      { name: "enhancement", color: "#a2eeef" },
      { name: "area: cli", color: "#3050f9" },
    ],
  },
];

/** The remembered labels with those of the tour's pages, as read at `at`. */
export function withDemoLabels(stored: StoredForgeLabels, at: number): StoredForgeLabels {
  const demo = FORGE_PAGES.map(({ url, labels }) => [
    forgeEntryKeyForUrl(url)!,
    { labels: [...labels], savedAt: at },
  ]);
  // What Deck read from the page itself stays.
  return { ...Object.fromEntries(demo), ...stored };
}

/** Without what `withDemoLabels` added; labels Deck read itself since then stay. */
export function withoutDemoLabels(
  stored: StoredForgeLabels,
  { at }: Pick<DemoSpace, "at">,
): StoredForgeLabels {
  const keys = new Set(FORGE_PAGES.map(({ url }) => forgeEntryKeyForUrl(url)));
  return Object.fromEntries(
    Object.entries(stored).filter(([key, { savedAt }]) => !(keys.has(key) && savedAt === at)),
  );
}

export const demoTabs = (settings: Pick<DisplaySettings, "forgeTree">): readonly DemoTab[] =>
  settings.forgeTree ? [...PAGES, ...FORGE_PAGES] : PAGES;

const DEMO_URLS = new Set([...PAGES, ...FORGE_PAGES].map((tab) => tab.url));

/** The link in the tour's "No more double tabs"; that page is in its space already. */
export const DEMO_LINK = wiki("Pizza").url;
/** What the tour has the user type as a todo. It goes again with the space. */
export const DEMO_TODO = "@call Sam in 20m";
const DEMO_TODO_TITLE = "call sam";

/** Still one of the tour's pages, wherever on the page it was scrolled to. */
export const isDemoUrl = (url: string): boolean => DEMO_URLS.has(url.split("#")[0] ?? "");

/** In `storage.local` while the space is there. */
export const TUTORIAL_SPACE_KEY = "tutorialSpace";

export interface DemoSpace {
  /** Empty when it could not be made: the tour then runs on the user's own tabs. */
  id: string;
  /** The space the user was in. */
  back?: string;
  /** `Date.now()` when the tour started. */
  at?: number;
}

/** Made during the tour, and with the title it told the user to type. */
export const isDemoTodo = (
  todo: { title: string; createdAt: number },
  { at }: Pick<DemoSpace, "at">,
): boolean =>
  at !== undefined && todo.createdAt >= at && todo.title.toLowerCase() === DEMO_TODO_TITLE;

export function parseDemoSpace(raw: unknown): DemoSpace | null {
  const { id, back, at } = (raw ?? {}) as Partial<DemoSpace>;
  if (typeof id !== "string") return null;
  return {
    id,
    ...(typeof back === "string" ? { back } : {}),
    ...(typeof at === "number" ? { at } : {}),
  };
}
