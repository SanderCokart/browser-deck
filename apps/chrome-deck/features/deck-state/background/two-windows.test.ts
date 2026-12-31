/**
 * Story 11 end to end: the real adapter and reducer against a fake Chrome
 * that sends Chrome's own echo events. Two windows, YouTube and Google.
 */
import { describe, expect, it } from "vitest";
import { FakeChrome } from "./fake-chrome";
import { folder, model, normal, pinned, space } from "../model/test-helpers";

const YT = "https://x.test/yt";
const G = "https://x.test/g";

function twoWindows() {
  const start = model({
    tabs: [normal("yt", "s1"), normal("g", "s1")],
    links: { yt: 100, g: 200 },
    linkWindows: { g: 2 },
    windows: { 1: "s1", 2: "s1" },
    active: { 1: 100, 2: 200 },
    focused: 2,
  });
  return new FakeChrome(start, [
    { id: 100, windowId: 1, url: YT, active: true },
    { id: 200, windowId: 2, url: G, active: true },
  ]);
}

/** What must hold whenever Chrome and Deck are quiet. */
async function expectConsistent(chrome: FakeChrome, deckIds = ["g", "yt"]) {
  const model = await chrome.deck.read();
  const { links, placeholders, windows } = model.session;
  // Every link and placeholder points at a real tab in the window Deck thinks.
  for (const [deckTabId, link] of Object.entries(links)) {
    expect(chrome.tabs.get(link.chromeTabId)?.windowId, `link ${deckTabId}`).toBe(link.windowId);
  }
  for (const [id, placeholder] of Object.entries(placeholders)) {
    expect(chrome.tabs.get(Number(id))?.windowId, `placeholder ${id}`).toBe(placeholder.windowId);
  }
  // No placeholder sits in the window where its tab is live.
  for (const placeholder of Object.values(placeholders)) {
    expect(links[placeholder.deckTabId]?.windowId).not.toBe(placeholder.windowId);
  }
  // Deck agrees with Chrome on what each window shows.
  for (const [windowId, window] of chrome.windows) {
    expect(windows[String(windowId)]?.activeChromeTabId, `active in ${windowId}`).toBe(
      window.active,
    );
  }
  // The window with focus shows a live tab, never a placeholder.
  if (chrome.focused != null) {
    const active = chrome.windows.get(chrome.focused)?.active;
    expect(
      active != null && placeholders[String(active)],
      "focused window shows a placeholder",
    ).toBeFalsy();
  }
  // Both windows keep both tabs (live or stale), once each has had them.
  for (const windowId of chrome.windows.keys()) {
    const here = (deckTabId: string) =>
      links[deckTabId]?.windowId === windowId ||
      Object.values(placeholders).some((p) => p.deckTabId === deckTabId && p.windowId === windowId);
    expect(deckIds.filter(here).sort(), `tabs kept in ${windowId}`).toEqual([...deckIds].sort());
  }
}

function placeholderOf(chrome: FakeChrome, windowId: number, deckTabId: string): number {
  for (const [id, tab] of chrome.tabs) {
    if (tab.windowId === windowId && tab.url.endsWith(`deck=${deckTabId}`)) return id;
  }
  throw new Error(`no placeholder of ${deckTabId} in ${windowId}`);
}

describe("two windows against Chrome's echoes", () => {
  it("the reported sequence: swap both ways, then click the stale tab in each window", async () => {
    const chrome = twoWindows();
    await chrome.openFromList(2, "yt");
    expect(chrome.active(2)?.url).toBe(YT);
    await chrome.focusWindow(1);
    expect(chrome.active(1)?.url).toBe(YT);
    await chrome.openFromList(1, "g");
    expect(chrome.active(1)?.url).toBe(G);
    await expectConsistent(chrome);

    // B shows the stale YouTube; clicking into B brings YouTube over.
    await chrome.focusWindow(2);
    expect(chrome.active(2)?.url).toBe(YT);
    await expectConsistent(chrome);

    // A shows Google, live. Clicking the stale YouTube tab in A brings it to A.
    await chrome.clickTab(1, placeholderOf(chrome, 1, "yt"));
    expect(chrome.active(1)?.url).toBe(YT);
    await expectConsistent(chrome);

    // And the stale Google tab in B.
    await chrome.clickTab(2, placeholderOf(chrome, 2, "g"));
    expect(chrome.active(2)?.url).toBe(G);
    await expectConsistent(chrome);
  });

  it("stays consistent under random clicks, focus and list picks", async () => {
    for (let seed = 1; seed <= 30; seed++) {
      const chrome = twoWindows();
      let state = seed;
      const random = (n: number) => {
        state = (state * 1103515245 + 12345) % 2 ** 31;
        return state % n;
      };
      const steps: string[] = [];
      try {
        // First make both windows hold both tabs.
        await chrome.openFromList(2, "yt");
        await chrome.focusWindow(1);
        await chrome.openFromList(1, "g");
        for (let step = 0; step < 40; step++) {
          const windowId = 1 + random(2);
          const action = random(3);
          let wanted: string | undefined;
          if (action === 0) {
            steps.push(`focus ${windowId}`);
            await chrome.focusWindow(windowId);
          } else if (action === 1) {
            wanted = random(2) ? YT : G;
            steps.push(`list ${windowId} ${wanted}`);
            await chrome.openFromList(windowId, wanted === YT ? "yt" : "g");
          } else {
            const ids = chrome.windows.get(windowId)?.tabs ?? [];
            const id = ids[random(ids.length)];
            if (id == null) continue;
            const url = chrome.tabs.get(id)?.url ?? "";
            wanted = url.endsWith("deck=yt") ? YT : url.endsWith("deck=g") ? G : url;
            steps.push(`click ${windowId} ${wanted}`);
            await chrome.clickTab(windowId, id);
          }
          // What the user picked is live and on screen in the window they used.
          if (wanted) expect(chrome.active(windowId)?.url, "picked tab on screen").toBe(wanted);
          expect(chrome.focused, "focus stays where the user is").toBe(windowId);
          await expectConsistent(chrome);
        }
      } catch (error) {
        throw new Error(
          `seed ${seed} after: ${steps.join(" → ")}\n${String(error)}\n${chrome.log.slice(-12).join("\n")}`,
        );
      }
    }
  });
});

describe("the reported run from two fresh windows", () => {
  it("YouTube stays reachable from window B after Google went back and forth", async () => {
    const start = model({ windows: { 1: "s1", 2: "s1" }, focused: 1 });
    const chrome = new FakeChrome(start, [
      { id: 10, windowId: 1, url: "chrome://newtab/", active: true },
      { id: 20, windowId: 2, url: "chrome://newtab/", active: true },
    ]);
    const isStale = (windowId: number) => chrome.active(windowId)?.url.includes("stale.html");

    // A: google.com in the first tab. Then a new tab, youtube.com.
    await chrome.navigate(10, G);
    const ntpA = await chrome.newTab(1);
    await chrome.navigate(ntpA, YT);
    const yt = await chrome.deckId(YT);
    const g = await chrome.deckId(G);

    // B: pick YouTube in the list; A gets the stale YouTube.
    await chrome.openFromList(2, yt);
    expect(chrome.active(2)?.url).toBe(YT);
    // Focus A: YouTube back to A.
    await chrome.focusWindow(1);
    expect(chrome.active(1)?.url).toBe(YT);
    expect(isStale(2)).toBe(true);

    // B: back to its New Tab page, pick Google.
    await chrome.clickTab(2, 20);
    await chrome.openFromList(2, g);
    expect(chrome.active(2)?.url).toBe(G);
    // A: a New Tab page, pick Google.
    const ntpA2 = await chrome.newTab(1);
    expect(chrome.active(1)?.id).toBe(ntpA2);
    await chrome.openFromList(1, g);
    expect(chrome.active(1)?.url).toBe(G);
    // Click into B: Google comes back to B.
    await chrome.focusWindow(2);
    expect(chrome.active(2)?.url).toBe(G);
    await expectConsistent(chrome, [yt, g]);

    // B: switch to the YouTube tab on the strip. It must come out of stasis.
    await chrome.clickTab(2, await chrome.tabFor(2, YT));
    expect(chrome.active(2)?.url, "YouTube live in B").toBe(YT);
  });
});

describe("a window never runs out of tabs", () => {
  /** Window 1 shows only the tab of folder f. `known`: what Deck thinks it shows. */
  const oneTab = (known?: number) =>
    new FakeChrome(
      model({
        spaces: [space("s1"), space("s2")],
        folders: [folder("f", "s1")],
        tabs: [pinned("p", "s1", 0, { folderId: "f" })],
        links: { p: 100 },
        active: known ? { 1: known } : {},
      }),
      [{ id: 100, windowId: 1, url: "https://x.test/p", active: true }],
    );
  const urls = (chrome: FakeChrome) => [...chrome.tabs.values()].map((tab) => tab.url);

  it.each([
    ["Deck knows what is on screen", 100],
    ["Deck thinks another tab is on screen", 999],
    ["Deck does not know what is on screen", undefined],
  ])("deleting the folder of its only tab opens one New Tab: %s", async (_name, known) => {
    const chrome = oneTab(known);
    await chrome.deck.dispatch({ type: "deleteFolder", folderId: "f" });
    await chrome.settle();
    expect(urls(chrome)).toEqual(["chrome://newtab/"]);
    expect(chrome.log[0]).toMatch(/^create/);
  });

  it("deleting its space opens something first too", async () => {
    const chrome = oneTab(100);
    await chrome.deck.dispatch({ type: "deleteSpace", spaceId: "s1" });
    await chrome.settle();
    expect(urls(chrome)).toEqual(["chrome://newtab/"]);
    expect(chrome.log[0]).toMatch(/^create/);
  });
});

describe("a new tab in a folder", () => {
  const start = (extra: object = {}) =>
    new FakeChrome(
      model({
        spaces: [space("s1"), space("s2")],
        folders: [{ ...folder("f", "s1"), collapsed: true, ...extra }],
        tabs: [pinned("p", "s1", 0, { folderId: "f" }), normal("n", "s1")],
        links: { n: 100 },
        active: { 1: 100 },
      }),
      [{ id: 100, windowId: 1, url: "https://x.test/n", active: true }],
    );
  /** Asks for the tab; the id of the New Tab page that opened. */
  const open = async (chrome: FakeChrome) => {
    await chrome.deck.dispatch({ type: "newTabInFolder", folderId: "f", windowId: 1 });
    await chrome.settle();
    return chrome.active(1)!.id;
  };
  const inFolder = async (chrome: FakeChrome) =>
    (await chrome.deck.read()).state.tabs.filter((tab) => tab.folderId === "f");

  it("the page it goes to is the folder's first tab, in the folder's section", async () => {
    const chrome = start();
    const page = await open(chrome);
    expect((await chrome.deck.read()).state.folders[0]!.collapsed).toBe(false);
    expect(await inFolder(chrome)).toHaveLength(1);
    await chrome.navigate(page, "https://x.test/new");
    expect(await inFolder(chrome)).toMatchObject([
      { url: "https://x.test/new", kind: "pinned", pinnedUrl: "https://x.test/new" },
      { id: "p" },
    ]);

    const below = start({ pinned: false });
    await below.navigate(await open(below), "https://x.test/new");
    expect((await inFolder(below))[0]).toMatchObject({ kind: "normal" });
  });

  it("a redirect on the way is where the pin goes; browsing on later is not", async () => {
    const chrome = start();
    const page = await open(chrome);
    await chrome.navigate(page, "https://x.test/short");
    await chrome.navigate(page, "https://x.test/long");
    await chrome.deck.dispatch({
      type: "chromeTabChanged",
      chromeTabId: page,
      windowId: 1,
      url: "https://x.test/long",
      title: "A page",
    });
    expect((await inFolder(chrome))[0]).toMatchObject({ pinnedUrl: "https://x.test/long" });
    await chrome.navigate(page, "https://x.test/further");
    expect((await inFolder(chrome))[0]).toMatchObject({
      ...{ url: "https://x.test/further", pinnedUrl: "https://x.test/long" },
    });
    expect((await chrome.deck.read()).session.newTabFolders).toBeUndefined();
  });

  it("closed, or with the folder gone, it leaves nothing behind", async () => {
    const chrome = start();
    const page = await open(chrome);
    await chrome.port().removeTab(page);
    await chrome.settle();
    expect((await chrome.deck.read()).session.newTabFolders).toBeUndefined();

    const gone = start();
    const other = await open(gone);
    await gone.deck.dispatch({ type: "deleteFolder", folderId: "f" });
    await gone.navigate(other, "https://x.test/new");
    const tabs = (await gone.deck.read()).state.tabs;
    expect(tabs.find((tab) => tab.url === "https://x.test/new")).toMatchObject({ kind: "normal" });
  });
});

describe("opening several tabs at once", () => {
  it("loads all of them, shows the last, and the New Tab page makes way", async () => {
    const chrome = new FakeChrome(
      model({
        spaces: [space("s1"), space("s2")],
        tabs: [pinned("a", "s2"), pinned("b", "s2"), pinned("live", "s2"), normal("c", "s2")],
        links: { live: 200 },
        linkWindows: { live: 2 },
        windows: { 1: "s1", 2: "s2" },
        active: { 1: 100, 2: 200 },
      }),
      [
        { id: 100, windowId: 1, url: "chrome://newtab/", active: true },
        { id: 200, windowId: 2, url: "https://x.test/live", active: true },
      ],
    );
    await chrome.deck.dispatch({
      ...{ type: "openAll", windowId: 1, replaceChromeTabId: 100 },
      deckTabIds: ["a", "b", "live", "gone", "c"],
    });
    await chrome.settle();
    const { links, windows } = (await chrome.deck.read()).session;
    expect(Object.keys(links).sort()).toEqual(["a", "b", "c", "live"]);
    expect(chrome.active(1)?.url).toBe("https://x.test/c");
    expect(windows["1"]?.spaceId).toBe("s2");
    // A tab that is open in another window stays there.
    expect(links.live).toEqual({ chromeTabId: 200, windowId: 2 });
    expect(chrome.tabs.has(100)).toBe(false);
  });
});

describe("a split pair in two windows", () => {
  const A = "https://x.test/a";
  const B = "https://x.test/b";
  const C = "https://x.test/c";

  it("moves to the other window as a pair, and stays one", async () => {
    const chrome = new FakeChrome(
      model({
        tabs: [normal("a", "s1"), normal("b", "s1"), normal("c", "s1")].map((tab) => ({
          ...tab,
          url: `https://x.test/${tab.id}`,
        })),
        links: { a: 100, b: 101, c: 200 },
        linkWindows: { c: 2 },
        windows: { 1: "s1", 2: "s1" },
        active: { 1: 100, 2: 200 },
        focused: 1,
      }),
      [
        { id: 100, windowId: 1, url: A, active: true },
        { id: 101, windowId: 1, url: B },
        { id: 200, windowId: 2, url: C, active: true },
      ],
    );
    await chrome.deck.dispatch({
      ...{ type: "split", windowId: 1 },
      ...{ deckTabId: "b", withId: "a", side: "left" },
    });
    await chrome.settle();
    expect(chrome.splits(1)).toEqual([[B, A]]);

    await chrome.openFromList(2, "a");
    expect(chrome.splits(2)).toEqual([[B, A]]);
    expect(chrome.active(2)?.url).toBe(A);
    expect((await chrome.deck.read()).state.splits).toEqual([["b", "a"]]);
    await expectConsistent(chrome, ["a", "b"]);

    const [tabId] = chrome.windows.get(2)!.tabs.filter((id) => chrome.tabs.get(id)?.url === A);
    await chrome.unsplit(tabId!);
    expect((await chrome.deck.read()).state.splits).toBeUndefined();
    expect(chrome.log.filter((line) => line.startsWith("WARN"))).toEqual([]);
  });
});
