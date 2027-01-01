import {
  FORGE_LABELS_STORAGE_KEY,
  parseStoredForgeLabels,
  type StoredForgeLabels,
} from "../../forge/model/forge-labels";
import { readDisplaySettings } from "../../settings/model/display-settings";
import { CUSTOM_TODOS_STORAGE_KEY, parseCustomTodos } from "../../todos/model/custom-todo";
import {
  demoTabs,
  isDemoTodo,
  parseDemoSpace,
  TUTORIAL_SPACE_KEY,
  withDemoLabels,
  withoutDemoLabels,
  type DemoSpace,
  type DemoTab,
} from "../model/demo";
import { parseTutorialStep, TUTORIAL_STEP_KEY } from "../model/progress";

/** How an app makes the tour's space and takes it away again. */
export interface DemoSpaceHost {
  create(tabs: readonly DemoTab[]): Promise<DemoSpace>;
  /** Only the tour's own tabs go; anything else in the space moves to `back`. */
  remove(space: DemoSpace): Promise<void>;
}

async function removeDemoTodo(space: DemoSpace): Promise<void> {
  const stored = await browser.storage.local.get(CUSTOM_TODOS_STORAGE_KEY);
  const todos = parseCustomTodos(stored[CUSTOM_TODOS_STORAGE_KEY]);
  const own = todos.filter((todo) => !isDemoTodo(todo, space));
  if (own.length < todos.length) {
    await browser.storage.local.set({ [CUSTOM_TODOS_STORAGE_KEY]: own });
  }
}

async function changeLabels(
  change: (labels: StoredForgeLabels) => StoredForgeLabels,
): Promise<void> {
  const stored = await browser.storage.local.get(FORGE_LABELS_STORAGE_KEY);
  const labels = parseStoredForgeLabels(stored[FORGE_LABELS_STORAGE_KEY]);
  await browser.storage.local.set({ [FORGE_LABELS_STORAGE_KEY]: change(labels) });
}

/** Keeps the space there exactly while the tour runs, also over a restart. */
export function registerDemoSpace(host: DemoSpaceHost): void {
  let queue = Promise.resolve();
  const enqueue = (task: () => Promise<void>) => {
    queue = queue.then(task).catch((error) => {
      console.warn("[deck] could not change the tutorial's space", error);
    });
  };

  const removeSpace = async () => {
    const stored = await browser.storage.local.get(TUTORIAL_SPACE_KEY);
    const space = parseDemoSpace(stored[TUTORIAL_SPACE_KEY]);
    if (!space) return;
    if (space.id) await host.remove(space);
    await removeDemoTodo(space);
    await changeLabels((labels) => withoutDemoLabels(labels, space));
    await browser.storage.local.remove(TUTORIAL_SPACE_KEY);
  };
  const reconcile = async () => {
    const stored = await browser.storage.local.get([TUTORIAL_STEP_KEY, TUTORIAL_SPACE_KEY]);
    if (parseTutorialStep(stored[TUTORIAL_STEP_KEY]) === null) return removeSpace();
    if (parseDemoSpace(stored[TUTORIAL_SPACE_KEY])) return;
    const at = Date.now();
    const settings = await readDisplaySettings();
    // First, so that they are there when the tabs are listed.
    if (settings.forgeTree) await changeLabels((labels) => withDemoLabels(labels, at));
    const space = await host.create(demoTabs(settings)).catch((error) => {
      console.warn("[deck] the tutorial runs without its own space", error);
      return { id: "" };
    });
    await browser.storage.local.set({ [TUTORIAL_SPACE_KEY]: { ...space, at } });
  };

  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[TUTORIAL_STEP_KEY];
    if (area !== "local" || !change) return;
    // Started over: it ends and starts in one go, and gets a new space.
    enqueue(parseTutorialStep(change.newValue) === null ? removeSpace : reconcile);
  });
  enqueue(reconcile);
}
