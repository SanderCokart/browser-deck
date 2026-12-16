import { h, render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SNAPSHOT_CHANGED_TYPE } from "../../../../shared/messaging/protocol";
import {
  SNAPSHOT_REQUEST_TIMEOUT_MS,
  useSearchSnapshot,
  type SearchSnapshotState,
} from "./useSearchSnapshot";

const tab = (id: number, title: string) => ({
  id,
  title,
  url: `https://example.com/${id}`,
  favIconUrl: "",
  windowId: 1,
});

const snapshot = (titles: string[]) => ({
  tabs: titles.map((title, index) => tab(index + 1, title)),
  spaces: [],
  timers: [],
  statuses: [],
});

// Preact runs effects on an animation frame.
const FRAME = 50;

type Listener = (message: unknown) => void;

function fakeBrowser(answers: (() => Promise<unknown>)[]) {
  const listeners = new Set<Listener>();
  const getSnapshot = vi.fn(() => (answers.shift() ?? (() => new Promise(() => {})))());
  vi.stubGlobal("browser", {
    runtime: {
      sendMessage: vi.fn((message: { type: string }) =>
        message.type === "getSnapshot" ? getSnapshot() : Promise.resolve([]),
      ),
      onMessage: {
        addListener: (listener: Listener) => listeners.add(listener),
        removeListener: (listener: Listener) => listeners.delete(listener),
      },
    },
  });
  return {
    getSnapshot,
    changed: () => listeners.forEach((listener) => listener({ type: SNAPSHOT_CHANGED_TYPE })),
  };
}

function mount() {
  const state: { current?: SearchSnapshotState } = {};
  function Harness() {
    state.current = useSearchSnapshot();
    return null;
  }
  const root = document.createElement("div");
  render(h(Harness, {}), root);
  return { state, unmount: () => render(null, root) };
}

const titles = (state: { current?: SearchSnapshotState }) =>
  state.current?.tabs.map((row) => row.title);

describe("useSearchSnapshot", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("retries a snapshot request that never answers, instead of loading forever", async () => {
    const background = fakeBrowser([() => new Promise(() => {}), async () => snapshot(["Fresh"])]);
    const { state, unmount } = mount();
    await vi.advanceTimersByTimeAsync(FRAME);
    expect(state.current?.loaded).toBe(false);

    await vi.advanceTimersByTimeAsync(SNAPSHOT_REQUEST_TIMEOUT_MS);

    expect(background.getSnapshot).toHaveBeenCalledTimes(2);
    expect(state.current?.loaded).toBe(true);
    expect(titles(state)).toEqual(["Fresh"]);
    unmount();
  });

  it("still follows changes after a request hung", async () => {
    const background = fakeBrowser([
      async () => snapshot(["First"]),
      () => new Promise(() => {}),
      async () => snapshot(["After the hang"]),
    ]);
    const { state, unmount } = mount();
    await vi.advanceTimersByTimeAsync(FRAME);
    expect(titles(state)).toEqual(["First"]);

    background.changed();
    await vi.advanceTimersByTimeAsync(FRAME);
    // A change while the request hangs is not lost.
    background.changed();
    await vi.advanceTimersByTimeAsync(SNAPSHOT_REQUEST_TIMEOUT_MS);

    expect(titles(state)).toEqual(["After the hang"]);
    unmount();
  });

  it("ignores a late answer older than one already shown", async () => {
    let lateAnswer: (value: unknown) => void = () => {};
    fakeBrowser([
      () => new Promise((resolve) => (lateAnswer = resolve)),
      async () => snapshot(["Newer"]),
    ]);
    const { state, unmount } = mount();
    await vi.advanceTimersByTimeAsync(FRAME + SNAPSHOT_REQUEST_TIMEOUT_MS);
    expect(titles(state)).toEqual(["Newer"]);

    lateAnswer(snapshot(["Stale"]));
    await vi.advanceTimersByTimeAsync(FRAME);

    expect(titles(state)).toEqual(["Newer"]);
    unmount();
  });
});
