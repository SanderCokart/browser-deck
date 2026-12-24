import type { createTimerService } from "@/features/timers/background/timer-service";
import {
  createTimerContextMenuItems,
  handleTimerContextMenuClick,
} from "@/features/timers/background/context-menu";
import {
  createTodoContextMenuItems,
  handleTodoContextMenuClick,
} from "@/features/todos/background/context-menu";
import type { TodoService } from "@/features/todos/background/todo-service";
import {
  createHostOverrideContextMenuItems,
  handleHostOverrideContextMenuClick,
  registerHostOverrideMenuRefresh,
} from "@/features/hosts/background/context-menu";
import type { HostOverrideService } from "@/features/hosts/background/host-override-service";
import {
  createReloadContextMenuItems,
  handleReloadContextMenuClick,
} from "@/features/search/background/reload-context-menu";
import {
  createSidebarContextMenuItems,
  handleSidebarContextMenuClick,
} from "@/features/search/background/sidebar-context-menu";
import { isUsableTabId } from "@browser-deck/deck/shared/types";

export interface ContextMenuServices {
  timers: ReturnType<typeof createTimerService>;
  todos: TodoService;
  hosts: HostOverrideService;
  /** Called after a menu click changed what the search UI shows. */
  onChanged(): void;
}

/** Registers every context-menu entry in one `removeAll` pass, so no feature wipes another's. */
export function registerContextMenus({
  timers,
  todos,
  hosts,
  onChanged,
}: ContextMenuServices): void {
  void browser.contextMenus.removeAll().then(() => {
    createTodoContextMenuItems();
    createTimerContextMenuItems();
    createReloadContextMenuItems();
    createHostOverrideContextMenuItems();
    createSidebarContextMenuItems();
  });
  registerHostOverrideMenuRefresh(hosts);

  browser.contextMenus.onClicked.addListener((info, tab) => {
    // Before anything that needs a tab: an empty Zen space has none.
    if (handleSidebarContextMenuClick(info.menuItemId)) {
      return;
    }
    if (handleTodoContextMenuClick(info, tab, todos, onChanged)) {
      return;
    }
    const tabId = tab?.id;
    if (!isUsableTabId(tabId)) {
      return;
    }
    if (handleTimerContextMenuClick(info.menuItemId, tabId, timers)) {
      return;
    }
    if (
      handleReloadContextMenuClick(info.menuItemId, tabId, async (id) => {
        await browser.tabs.reload(id);
      })
    ) {
      return;
    }
    handleHostOverrideContextMenuClick(info.menuItemId, info.checked, tabId, hosts, onChanged);
  });
}
