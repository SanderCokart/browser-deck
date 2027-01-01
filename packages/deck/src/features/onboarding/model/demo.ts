import { demoTabs } from "../../tutorial/model/demo";
import type { CustomTodo } from "../../todos/model/custom-todo";
import {
  tabKey,
  type FolderInfo,
  type SpaceInfo,
  type TabInfo,
  type TabKey,
  type TabTodo,
} from "../../../shared/types";

/** What the setup's example lists: at least two of everything a gap is between. */

const ANIMALS: FolderInfo = { id: "demo-animals", name: "Animals" };
const PETS: FolderInfo = { id: "demo-pets", name: "Pets" };
const WILD: FolderInfo = { id: "demo-wild", name: "Wild" };

let count = 0;
const tab = (title: string, more: Partial<TabInfo> = {}): TabInfo => {
  const id = ++count;
  return {
    id,
    domId: `demo-${id}`,
    title,
    url: `https://${title.toLowerCase().replaceAll(" ", "-")}.example/`,
    favIconUrl: "",
    windowId: 1,
    ...more,
  };
};
const inFolder = (...path: FolderInfo[]): Partial<TabInfo> => {
  const folder = path.at(-1)!;
  return { folderId: folder.id, folderName: folder.name, folderPath: path, pinned: true };
};

const TODO_TABS = [tab("Book the train"), tab("Water the plants")];

export const DEMO_TABS: TabInfo[] = [
  tab("Mail", { essential: true }),
  tab("Calendar", { essential: true }),
  tab("Capybara", inFolder(ANIMALS)),
  tab("Octopus", inFolder(ANIMALS)),
  tab("Rabbit", inFolder(ANIMALS, PETS)),
  tab("Cat", inFolder(ANIMALS, PETS)),
  tab("Fox", inFolder(ANIMALS, WILD)),
  tab("Owl", inFolder(ANIMALS, WILD)),
  tab("Pizza"),
  tab("Volcano"),
  ...TODO_TABS,
  ...demoTabs({ forgeTree: true })
    .filter(({ url }) => url.startsWith("https://github.com/"))
    .map(({ title, url }) => tab(title, { url })),
];

export const DEMO_SPACES: SpaceInfo[] = [
  { id: "demo-home", name: "Home", icon: "🏠", isActive: true },
  { id: "demo-work", name: "Work", icon: "💼", isActive: false },
  { id: "demo-travel", name: "Travel", icon: "✈️", isActive: false },
];

export const DEMO_TODOS = new Map<TabKey, TabTodo>(
  TODO_TABS.map((row) => [tabKey(row)!, { tabId: row.id!, status: "todo" }]),
);

export const DEMO_CUSTOM_TODOS: CustomTodo[] = [
  { id: "demo-todo", title: "Call Sam", createdAt: 0 },
];
