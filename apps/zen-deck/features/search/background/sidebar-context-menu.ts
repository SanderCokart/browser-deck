import { formatError, LOG_PREFIX } from "@browser-deck/deck/shared/log";

const SIDEBAR_MENU_ID = "toggle-sidebar";

/** Firefox's sidebar API, which Chrome's typings do not know about. */
interface WithSidebarAction {
  sidebarAction: { toggle(): Promise<void> };
}

/** Adds the sidebar to the toolbar button's right-click menu. */
export function createSidebarContextMenuItems(): void {
  browser.contextMenus.create({
    id: SIDEBAR_MENU_ID,
    title: "Toggle sidebar",
    contexts: ["browser_action"],
  });
}

/**
 * Call it first and without awaiting anything: Firefox only lets a sidebar open
 * while it is still handling the click.
 */
export function handleSidebarContextMenuClick(menuItemId: string | number): boolean {
  if (menuItemId !== SIDEBAR_MENU_ID) {
    return false;
  }
  void (browser as unknown as WithSidebarAction).sidebarAction.toggle().catch((error: unknown) => {
    console.error(`${LOG_PREFIX} Could not toggle the sidebar:`, formatError(error));
  });
  return true;
}
