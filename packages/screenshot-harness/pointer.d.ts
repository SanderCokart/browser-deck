import type { Locator, Page } from "@playwright/test";

/** For `context.addInitScript`: draws a pointer, and the row being dragged. */
export function showPointer(): void;

/** Moves the pointer at a speed the eye can follow. `at` is a part of the element's box. */
export function glide(page: Page, target: Locator, at?: { x?: number; y?: number }): Promise<void>;

export function pointAndClick(
  page: Page,
  target: Locator,
  options?: Parameters<Locator["click"]>[0],
): Promise<void>;

export function dragTo(
  page: Page,
  row: Locator,
  target: Locator,
  at?: { x?: number; y?: number },
): Promise<void>;

/** Picks a colour and a texture in an open space theme dialog, and saves. */
export function designTheme(page: Page): Promise<void>;

/** Through the first-run setup, in the `setup-complexity` scene. Sets `page.readyAt`. */
export function takeSetup(page: Page): Promise<void>;

/** Three hands-on steps of the tutorial, in the `tutorial` scene. Sets `page.readyAt`. */
export function takeTour(page: Page): Promise<void>;
