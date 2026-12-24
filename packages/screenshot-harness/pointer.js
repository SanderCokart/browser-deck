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
      const row = event.target.closest(".cd-row");
      const copy = row.cloneNode(true);
      copy.style.cssText = `position:absolute;left:10px;top:8px;width:${row.clientWidth}px;box-sizing:border-box;opacity:.75`;
      const list = document.createElement("div");
      list.className = "cd-sidebar";
      list.dataset.zenUi = "";
      list.dataset.theme = row.closest(".cd-sidebar").dataset.theme;
      list.style.cssText = "display:contents";
      list.append(copy);
      pointer?.append(list);
      addEventListener("dragend", () => list.remove(), { once: true, capture: true });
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
