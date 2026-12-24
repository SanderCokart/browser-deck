import { motion, type Transition } from "motion/react";
import { hostnameOf } from "../../model/host-override";
import { HostOverview } from "./HostOverview";
import type {
  HostOverrideGroup,
  TabHostOverrides,
  TabInfo,
  TabKey,
} from "../../../../shared/types";
import { formatTabDisplayTitle, itemKey } from "../../../../shared/types";
import { ChevronDownIcon } from "@browser-deck/ui/primitives/ChevronDownIcon";

/** The spring tab cards move on when the viewed tab changes, close to the todo reorder feel. */
export const HOST_SWAP_TRANSITION: Transition = { type: "spring", stiffness: 380, damping: 36 };

/**
 * Shared between a tab's card in "Other tabs" and the header card, so the
 * card visibly travels between the two when the viewed tab changes.
 */
export function hostTabLayoutId(tab: TabKey): string {
  return `host-tab-${tab}`;
}

export interface OtherTabsSectionProps {
  /** Tabs other than the one being viewed, each with its own routes. */
  entries: readonly TabHostOverrides[];
  /** What the background knows about each tab, by its key; a tab still loading has no entry. */
  tabs: ReadonlyMap<TabKey, TabInfo>;
  /** Switches the view to that tab's routes. */
  onSelectTab: (tab: TabKey) => void;
  onToggle: (tab: TabKey, group: HostOverrideGroup, enabled: boolean) => void;
  /** "Other tabs" beside a viewed tab; "Tabs" when the popup has none. */
  title?: string;
}

/**
 * Every other tab that has routes of its own: a row naming the tab (click to
 * switch to it) over its groups, which can only be switched on or off here.
 */
export function OtherTabsSection({
  entries,
  tabs,
  onSelectTab,
  onToggle,
  title = "Other tabs",
}: OtherTabsSectionProps) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <section class="flex flex-col gap-[var(--zen-space-2)]" data-testid="zen-hosts-other-tabs">
      <span class="text-zen-subtle text-[length:var(--zen-text-sm)]">{title}</span>
      {entries.map((entry) => {
        const { groups } = entry;
        const key = itemKey(entry);
        const tab = tabs.get(key);
        const title = tab ? formatTabDisplayTitle(tab) : "Loading tab…";
        const details = tab
          ? [tab.workspaceName, hostnameOf(tab.url) || tab.url].filter(Boolean).join(" · ")
          : "";
        return (
          <motion.div
            key={key}
            layout="position"
            layoutId={hostTabLayoutId(key)}
            className="zs-well flex flex-col gap-[var(--zen-space-2)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-3)]"
          >
            <button
              type="button"
              class="flex w-full cursor-pointer items-center gap-[var(--zen-space-2)] border-0 bg-transparent p-0 text-left font-[inherit] text-[length:var(--zen-text-sm)] text-inherit"
              aria-label={`Show routes for ${title}`}
              onClick={() => onSelectTab(key)}
            >
              {tab?.favIconUrl ? (
                <img
                  src={tab.favIconUrl}
                  alt=""
                  class="size-[var(--zen-icon-sm)] shrink-0 rounded-sm"
                />
              ) : (
                <span class="size-[var(--zen-icon-sm)] shrink-0" aria-hidden="true" />
              )}
              <span class="min-w-0 flex-1 truncate font-semibold">{title}</span>
              {details && (
                <span class="text-zen-faint max-w-[50%] shrink-0 truncate">{details}</span>
              )}
              <ChevronDownIcon class="text-zen-faint size-[var(--zen-icon-sm)] shrink-0 -rotate-90" />
            </button>
            {/* Indented so the groups read as belonging to the tab above them. */}
            <div class="pl-[var(--zen-space-4)]">
              <HostOverview
                readOnly
                tabGroups={groups}
                globalGroups={[]}
                onToggle={(_scope, group, enabled) => onToggle(key, group, enabled)}
              />
            </div>
          </motion.div>
        );
      })}
    </section>
  );
}
