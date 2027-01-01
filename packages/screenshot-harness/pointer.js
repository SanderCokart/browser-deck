/* global document, addEventListener -- showPointer runs in the page. */
/** Draws a pointer, and the row being dragged: a recording has neither. */
export function showPointer() {
  let pointer;
  const follow = (event) => {
    if (!pointer) {
      pointer = document.createElement("div");
      pointer.style.cssText = "position:fixed;left:0;top:0;z-index:99999;pointer-events:none";
      pointer.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 24 24" style="display:block"><path d="M4 2v17l4.6-4.2 2.8 6.6 3-1.3-2.8-6.4H18z" fill="#fff" stroke="#000" stroke-width="1.4"/></svg>';
      document.body.append(pointer);
    }
    pointer.style.transform = `translate(${event.clientX - 3}px, ${event.clientY - 1}px)`;
  };
  addEventListener("mousemove", follow, true);
  addEventListener("dragover", follow, true);
  addEventListener(
    "dragstart",
    (event) => {
      const row = event.target;
      const copy = row.cloneNode(true);
      copy.style.cssText = `position:absolute;left:10px;top:8px;width:${Math.min(row.offsetWidth, 330)}px;box-sizing:border-box;opacity:.75`;
      // The row's styles come from the surface it is in, so it gets a copy of that too.
      const list = row.closest("[data-zen-ui]").cloneNode(false);
      list.style.display = "contents";
      list.append(copy);
      pointer?.append(list);
      // A dropped row may be gone from the page by then, and get no dragend.
      for (const end of ["drop", "dragend"]) {
        addEventListener(end, () => list.remove(), { once: true, capture: true });
      }
    },
    true,
  );
}

const pointerAt = new WeakMap();

/** Moves the pointer at a speed the eye can follow. `at` is a part of the element's box. */
export async function glide(page, target, { x = 0.5, y = 0.5 } = {}) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("nothing to point at");
  const from = pointerAt.get(page) ?? { x: 420, y: 520 };
  const to = { x: box.x + box.width * x, y: box.y + box.height * y };
  const steps = Math.max(12, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 14));
  for (let step = 1; step <= steps; step += 1) {
    const part = (1 - Math.cos((Math.PI * step) / steps)) / 2;
    await page.mouse.move(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part);
    await page.waitForTimeout(14);
  }
  pointerAt.set(page, to);
  await page.waitForTimeout(150);
}

export async function pointAndClick(page, target, options) {
  await glide(page, target);
  await target.click(options);
}

/** Drags a tab row; the drop mark stays up long enough to see. */
export async function dragTo(page, row, target, at) {
  await glide(page, row, { x: 0.35 });
  await page.mouse.down();
  await page.waitForTimeout(200);
  await glide(page, target, at);
  await page.waitForTimeout(500);
  await page.mouse.up();
  await page.waitForTimeout(1100);
}

/** In the open theme dialog: over the wheel, two textures, Save. Both apps have this dialog. */
export async function designTheme(page) {
  const wheel = page.getByTestId("zen-color-wheel");
  await glide(page, wheel, { x: 0.3, y: 0.4 });
  await page.mouse.down();
  await glide(page, wheel, { x: 0.3, y: 0.62 });
  await glide(page, wheel, { x: 0.45, y: 0.75 });
  await glide(page, wheel, { x: 0.62, y: 0.68 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  for (const texture of ["lines", "grain"]) {
    const tile = page.getByTestId(`zen-texture-${texture}`);
    await glide(page, tile);
    await tile.check();
    await page.waitForTimeout(900);
  }
  await pointAndClick(page, page.getByRole("button", { name: "Save" }));
}

/** Through the first-run setup, from its first step on Simple. Both apps have the same. */
export async function takeSetup(page) {
  const step = (id) => page.locator(`[data-testid='zen-setup'][data-step='${id}']`).waitFor();
  const next = () => pointAndClick(page, page.getByTestId("zen-setup-next"));
  const slide = async (id, values) => {
    await glide(page, page.getByTestId(id));
    for (const value of values) {
      await page.getByTestId(id).fill(String(value));
      await page.waitForTimeout(220);
    }
    await page.waitForTimeout(500);
  };
  await step("complexity");
  page.readyAt = Date.now();
  await page.waitForTimeout(900);
  await slide("zen-complexity-preset", [1, 2, 3]);
  await next();
  await step("theme");
  await page.waitForTimeout(500);
  await glide(page, page.getByTestId("zen-open-transition"));
  await page.getByTestId("zen-open-transition").selectOption("slide-up");
  await page.waitForTimeout(1900);
  await next();
  await step("actions");
  await page.waitForTimeout(900);
  await next();
  await step("size");
  await glide(page, page.getByTestId("zen-setup-demo"));
  await page.keyboard.down("Control");
  for (const up of [-1, -1, -1, -1, -1, 1, 1, 1]) {
    await page.mouse.wheel(0, up * 100);
    await page.waitForTimeout(260);
  }
  await page.keyboard.up("Control");
  await page.waitForTimeout(600);
  await next();
  await step("sound");
  await page.waitForTimeout(900);
  await next();
  await step("gaps");
  await page.waitForTimeout(500);
  await slide("zen-tabGap", [8, 12, 16, 20]);
  await slide("zen-folderGap", [20, 28, 36]);
  await page.waitForTimeout(900);
}

/** Three steps of the tutorial, from "The tab menu". Both apps have the same. */
export async function takeTour(page) {
  const step = (id) =>
    page.locator(`[data-testid='zen-tutorial'][data-step='${id}'][data-shown]`).waitFor();
  const row = (name) => page.getByTestId("zen-search-item").filter({ hasText: `${name} - ` });
  const next = async () => {
    await page.locator("[data-testid='zen-tutorial-task'][data-done]").waitFor();
    await page.waitForTimeout(900);
    await pointAndClick(page, page.getByTestId("zen-tutorial-next"));
  };
  await step("menu");
  page.readyAt = Date.now();
  await page.waitForTimeout(1600);
  await pointAndClick(page, row("Internal combustion engine"), { button: "right" });
  await next();
  await step("pick");
  await page.waitForTimeout(1400);
  for (const name of ["Pizza", "Volcano"]) {
    await pointAndClick(page, row(name), { modifiers: ["Control"] });
  }
  await next();
  await step("folders");
  await page.waitForTimeout(2200);
}
