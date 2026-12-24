import type { Locator, Page } from "@playwright/test";

/** For `context.addInitScript`: draws a pointer, and the side panel row being dragged. */
export function showPointer(): void;

/** Moves the pointer at a speed the eye can follow. `at` is a part of the element's box. */
export function glide(page: Page, target: Locator, at?: { x?: number; y?: number }): Promise<void>;

export function pointAndClick(
  page: Page,
  target: Locator,
  options?: Parameters<Locator["click"]>[0],
): Promise<void>;
