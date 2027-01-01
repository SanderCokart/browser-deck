import { useState } from "preact/hooks";
import type { ResolvedTheme } from "@browser-deck/ui/theme";
import { cn } from "@browser-deck/ui/cn";
import type { TabKey, TabTimer, TrafficLight } from "../../../shared/types";
import { ForgeIssueNavigator } from "../../forge/ui/ForgeIssueNavigator";
import { SearchResultsList } from "../../search/ui/components/SearchResultsList";
import { useSearchResults } from "../../search/ui/hooks/useSearchResults";
import { usePageZoom } from "../../search/ui/hooks/usePageZoom";
import type { SettingsCapabilities } from "../../settings/model/complexity";
import type { DisplaySettings } from "../../settings/model/display-settings";
import { themeColorStyle } from "../../settings/model/theme-colors";
import { uiScaleStyle } from "../../settings/model/ui-scale";
import { TagContext } from "../../tags/ui/TagContext";
import { TodoNavigator } from "../../todos/ui/TodoNavigator";
import { DEMO_CUSTOM_TODOS, DEMO_SPACES, DEMO_TABS, DEMO_TODOS } from "../model/demo";

const nothing = () => undefined;
const swallow = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};
const NO_FOLDERS: ReadonlySet<string> = new Set();
const NO_NAMES = {};
const NO_TIMERS = new Map<TabKey, TabTimer>();
const NO_LIGHTS = new Map<TabKey, TrafficLight>();

/**
 * An example to set sizes and gaps by: the real lists of the search, with made-up tabs and
 * nothing to click. It lists results, as there every gap has something to separate.
 */
export function DemoDeck({
  settings,
  theme,
  capabilities,
  showBoxes = false,
  class: className,
}: {
  settings: DisplaySettings;
  theme: ResolvedTheme;
  capabilities: SettingsCapabilities;
  /** Every row filled in, as under the mouse, to tell its padding from the gap around it. */
  showBoxes?: boolean;
  class?: string;
}) {
  // Inert things do not react to the mouse either, so only while it is elsewhere.
  const [hovered, setHovered] = useState(false);
  const zoom = usePageZoom(true);
  const results = useSearchResults({
    tabs: DEMO_TABS,
    // Chrome Deck does not list spaces here.
    spaces: capabilities.overlayPinnedSources ? DEMO_SPACES : [],
    essentialNames: NO_NAMES,
    todos: DEMO_TODOS,
    displaySettings: settings,
    layout: "overlay",
    query: "",
    forgeSortMode: "asc",
  });
  const rows = {
    timers: NO_TIMERS,
    todos: DEMO_TODOS,
    statuses: NO_LIGHTS,
    timerTabId: null,
    statusMenuTabId: null,
    onContextMenu: nothing,
    onToggleTodo: nothing,
    onToggleTimerForm: nothing,
    onOpenTimerPopup: nothing,
    onSetTimer: nothing,
    onClearTimer: nothing,
    onOpenStatusMenu: nothing,
  };
  return (
    <div
      class={cn("zen-scroll min-w-0 overflow-y-auto", className)}
      data-testid="zen-setup-demo"
      role="img"
      aria-label="Example of the search with these settings"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerDownCapture={swallow}
      onMouseDownCapture={swallow}
      onClickCapture={swallow}
      onContextMenuCapture={swallow}
    >
      {/* No tags: the user's own go by the ids of their own tabs. */}
      <TagContext.Provider value={null}>
        <div
          inert={!hovered}
          data-boxes={showBoxes || undefined}
          class="flex min-w-0 flex-wrap items-start gap-[var(--zen-space-6)] bg-transparent"
          data-zen-ui
          data-theme={theme}
          style={{
            ...uiScaleStyle(settings, "overlay", zoom),
            colorScheme: theme,
            ...themeColorStyle(theme, settings),
          }}
        >
          <div class="zs-card min-w-0 flex-[3_1_calc(var(--zen-font-size)*17)] p-[var(--zen-space-5)]">
            <ul
              class={cn(
                "zs-side m-0 flex list-none flex-col gap-[var(--zen-section-gap)] p-0",
                "[&>li]:py-[var(--zen-section-pad)] [&>section>li]:py-[var(--zen-section-pad)]",
              )}
            >
              <SearchResultsList
                {...rows}
                groups={results.itemGroups}
                itemIndices={results.itemIndices}
                selectedIndex={-1}
                navigateForge={false}
                displaySettings={settings}
                collapsedFolders={NO_FOLDERS}
                onToggleFolder={nothing}
                registerOption={nothing}
                onActivate={nothing}
                sidebarLayout
              />
            </ul>
          </div>
          {(settings.todos || settings.forgeTree) && (
            <div class="flex min-w-0 flex-[4_1_calc(var(--zen-font-size)*26)] flex-col gap-[var(--zen-space-6)]">
              {settings.todos && (
                <TodoNavigator
                  {...rows}
                  tabs={results.todoTabs}
                  customTodos={DEMO_CUSTOM_TODOS}
                  truncate={settings.truncateIssueTitles}
                  selectedIndex={-1}
                  onActivate={nothing}
                  onSelect={nothing}
                  onDone={nothing}
                  onClear={nothing}
                  displaySettings={settings}
                  fill={false}
                />
              )}
              {settings.forgeTree && (
                <ForgeIssueNavigator
                  {...rows}
                  entries={results.listedForgeIssueEntries}
                  truncate={settings.truncateIssueTitles}
                  sortMode="asc"
                  keyboardEntries={results.navigatorEntries}
                  kindFilter="all"
                  kindCounts={results.forgeKindCounts}
                  onKindFilterChange={nothing}
                  collapsed={NO_FOLDERS}
                  onToggleGroup={nothing}
                  selectedIndex={-1}
                  onActivate={nothing}
                  onSelect={nothing}
                  onSortChange={nothing}
                  displaySettings={settings}
                  groupByIssue={false}
                />
              )}
            </div>
          )}
        </div>
      </TagContext.Provider>
    </div>
  );
}
