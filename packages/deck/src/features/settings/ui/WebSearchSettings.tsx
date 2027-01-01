import { SEARCH_ENGINES } from "@browser-deck/core/search/web-search";
import { Module } from "@browser-deck/ui/primitives/Module";
import { Select } from "@browser-deck/ui/primitives/Select";
import { HintCopy, type SettingsModuleProps } from "./settings-bits";

const ENGINES = SEARCH_ENGINES.map(({ id, name }) => ({ value: id, label: name }));

/** The engine of every tab that has none of its own (`search/model/tab-search-engine.ts`). */
export function WebSearchSettings({ settings, onChange }: SettingsModuleProps) {
  return (
    <Module title="Web search">
      <HintCopy
        label="Search engine"
        hint="What Shift+Enter searches with. Choose another one in the search while you are on a tab, and that tab keeps it."
      />
      <Select
        label="Search engine"
        data-testid="zen-default-search-engine"
        options={ENGINES}
        value={settings.searchEngine}
        onChange={(searchEngine) => onChange({ searchEngine })}
      />
    </Module>
  );
}
