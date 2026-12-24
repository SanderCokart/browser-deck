import { describe, expect, it } from "vitest";
import { createOpenedTabs } from "./opened-tabs";

/** What Chromium 156 reports for each way of opening a tab. */
function open(
  tab: { active: boolean; pendingUrl?: string },
  transitionType: string,
  sourceTabId?: number,
) {
  const opened = createOpenedTabs();
  opened.created({ id: 5, url: "", ...tab });
  if (sourceTabId !== undefined) opened.navigationTarget({ tabId: 5, sourceTabId });
  return opened.committed({ tabId: 5, transitionType });
}
const pendingUrl = "https://a.test/";

describe("createOpenedTabs", () => {
  it("knows a link another app handed over", () => {
    expect(open({ active: true, pendingUrl }, "start_page")).toEqual({});
  });

  it("knows a link that a page opens in a new tab", () => {
    expect(open({ active: true }, "link", 4)).toEqual({ sourceChromeTabId: 4 });
  });

  it("leaves a second copy the user asked for alone", () => {
    expect(open({ active: false, pendingUrl }, "link", 4)).toBeUndefined();
    expect(open({ active: true, pendingUrl }, "link", 4)).toBeUndefined();
  });

  it("leaves forms, other extensions and duplicated tabs alone", () => {
    expect(open({ active: true }, "form_submit", 4)).toBeUndefined();
    expect(open({ active: true, pendingUrl }, "link")).toBeUndefined();
    expect(open({ active: true, pendingUrl }, "reload")).toBeUndefined();
  });

  it("looks at a new tab's first page only", () => {
    const opened = createOpenedTabs();
    opened.created({ id: 5, active: true });
    opened.navigationTarget({ tabId: 5, sourceTabId: 4 });
    expect(opened.committed({ tabId: 5, transitionType: "typed" })).toBeUndefined();
    expect(opened.committed({ tabId: 5, transitionType: "link" })).toBeUndefined();
    expect(opened.committed({ tabId: 9, transitionType: "start_page" })).toBeUndefined();
  });
});
