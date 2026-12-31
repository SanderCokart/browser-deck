import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TabFolderHeader } from "./TabFolderHeader";

let root: HTMLDivElement;
afterEach(() => {
  render(null, root);
  document.body.replaceChildren();
});

/** The search box with focus, and a folder's heading. */
async function mount(onDragStart?: () => void) {
  root = document.createElement("div");
  const input = document.createElement("input");
  document.body.append(input, root);
  await act(async () => {
    render(
      <TabFolderHeader open sub={false} count={1} onToggle={vi.fn()} onDragStart={onDragStart}>
        Work
      </TabFolderHeader>,
      root,
    );
  });
  input.focus();
  const heading = root.querySelector("button")!;
  /** As a browser does: focus follows a mouse-down that was not refused. */
  const press = () => {
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    if (heading.dispatchEvent(event)) heading.focus();
    return event;
  };
  return { input, heading, press };
}

describe("pressing a folder's heading", () => {
  it.each(["mouseup", "dragend", "drop"])(
    "leaves focus alone while the button is down, or no drag starts; gives it back on %s",
    async (end) => {
      const { input, heading, press } = await mount(vi.fn());
      expect(press().defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(heading);
      heading.dispatchEvent(new Event(end, { bubbles: true }));
      expect(document.activeElement).toBe(input);
    },
  );

  it("never takes focus where folders cannot be dragged", async () => {
    const { input, press } = await mount();
    expect(press().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
  });
});
