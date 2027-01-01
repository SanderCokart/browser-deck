import { cn } from "@browser-deck/ui/cn";
import { gridsVisible, type SettingsCapabilities } from "../model/complexity";
import type { DisplaySettings } from "../model/display-settings";
import { HintSwitch, type SettingsModuleProps } from "./settings-bits";

type BooleanKey = {
  [Key in keyof DisplaySettings]: DisplaySettings[Key] extends boolean ? Key : never;
}[keyof DisplaySettings];

interface SettingSwitch {
  key: BooleanKey;
  label: string;
  hint: string;
  /** Whether what it is about is turned on. The first-run setup only has those. */
  used: (settings: DisplaySettings) => boolean;
  /** Greyed out: it has nothing to act on now. */
  idle?: (settings: DisplaySettings) => boolean;
  /** Belongs to the switch above it. */
  indent?: boolean;
}

export interface SwitchGroup {
  id: "lists" | "deck" | "issues" | "todos";
  title: string;
  switches: readonly SettingSwitch[];
}

const always = () => true;
const issueTodos = (settings: DisplaySettings) => settings.todos && settings.forgeTree;

/** The settings that are only a switch, by what they are about. */
export function switchGroups(
  productName: string,
  capabilities: SettingsCapabilities,
): readonly SwitchGroup[] {
  return [
    {
      id: "lists",
      title: "Lists",
      switches: [
        {
          key: "truncateTabTitles",
          label: "Truncate tab titles",
          hint: "Cuts each tab and space title to one line. Off, long titles wrap onto as many lines as they need.",
          used: always,
        },
        {
          key: "truncateIssueTitles",
          label: "Truncate issue titles",
          hint: "Cuts each title in the issue navigator to one line. Off, long titles wrap onto as many lines as they need.",
          used: (settings) => settings.forgeTree,
        },
        {
          key: "groupFolders",
          label: "Group tabs by folders",
          hint: "Shows each folder as a separate section in the tab results.",
          used: (settings) => settings.groupFolders,
        },
        ...(capabilities.nestedFolders
          ? [
              {
                key: "groupSubfolders" as const,
                label: "Group by subfolders",
                hint: "Adds nested folder sections inside their parent folder.",
                used: (settings: DisplaySettings) => settings.groupFolders,
                idle: (settings: DisplaySettings) => !settings.groupFolders,
                indent: true,
              },
            ]
          : []),
      ],
    },
    {
      id: "deck",
      title: productName,
      switches: [
        ...(capabilities.overlayPinnedSources
          ? [
              {
                key: "hideSpacesInOverlay" as const,
                label: "Hide spaces",
                hint: `Removes the spaces grid from the ${productName}. You can still find a space by searching; this does not hide spaces from search results.`,
                used: gridsVisible,
              },
              {
                key: "hideEssentialsInOverlay" as const,
                label: "Hide essentials",
                hint: `Removes the essentials grid from the ${productName}. You can still find those tabs by searching; this does not hide them from search results.`,
                used: gridsVisible,
              },
            ]
          : []),
        {
          key: "reuseExternalTabs",
          label: "Reuse tab",
          hint: "When another app or a page link opens an address in a new tab, focus the tab that already has it. Middle- and Ctrl-clicks still open a second copy.",
          used: (settings) => settings.reuseExternalTabs,
        },
      ],
    },
    {
      id: "issues",
      title: "Issues",
      switches: [
        {
          key: "detectForgeIssues",
          label: "Auto-detect",
          hint: "Finds GitHub and GitLab issue and request tabs and shows them in the issue navigator.",
          used: (settings) => settings.forgeTree,
        },
        ...(capabilities.organizeIssues
          ? [
              {
                key: "confirmOrganizeForgeTabs" as const,
                label: "Confirm organize",
                hint: "Ask before the issue navigator creates Zen folders and moves tabs into them. Uncheck, or choose Don't ask this again on that prompt, to skip it.",
                used: (settings: DisplaySettings) => settings.forgeTree,
                idle: (settings: DisplaySettings) => !settings.detectForgeIssues,
              },
            ]
          : []),
      ],
    },
    {
      id: "todos",
      title: "Todos",
      switches: [
        {
          key: "filterTodosFromTabs",
          label: "Leave Tabs",
          hint: "When on, marking a tab as a todo takes it out of the overlay tab list and lists it only under Todos. When off, it stays in Tabs and is copied to Todos. Needs Todos. A > command still lists those tabs so it can act on them.",
          used: (settings) => settings.todos,
          idle: (settings) => !settings.todos,
        },
        {
          key: "filterTodosFromForgeTree",
          label: "Leave Issues",
          hint: "When on, marking an issue or request as a todo takes it out of Issues and Requests and lists it only under Todos. All still counts it. When off, it stays in the tree and is copied to Todos. Needs Todos and the issue tree.",
          used: issueTodos,
          idle: (settings) => !issueTodos(settings),
        },
        {
          key: "overlayTodoColumn",
          label: "WQHD column",
          hint: "On 1440p (WQHD, about 2560px wide) and wider, todos get their own column. Off, they stay in Issues and Requests, the same as on a narrower overlay. Below that they always share that pane. Needs Todos and the issue tree.",
          used: issueTodos,
          idle: (settings) => !issueTodos(settings),
        },
      ],
    },
  ];
}

export function GroupSwitches({
  group,
  settings,
  onChange,
  showHints = false,
}: SettingsModuleProps & { group: Pick<SwitchGroup, "switches">; showHints?: boolean }) {
  return (
    <>
      {group.switches.map(({ key, label, hint, idle, indent }) => {
        const isIdle = idle?.(settings) ?? false;
        return (
          <HintSwitch
            key={key}
            class={cn(indent && "ml-[var(--zen-space-4)]", isIdle && "opacity-50")}
            testId={`zen-${key}`}
            checked={settings[key]}
            disabled={isIdle}
            label={label}
            hint={hint}
            showHint={showHints}
            onChange={(checked) => onChange({ [key]: checked })}
          />
        );
      })}
    </>
  );
}
