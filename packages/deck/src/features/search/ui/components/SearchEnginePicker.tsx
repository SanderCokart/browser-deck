import {
  SEARCH_ENGINES,
  searchEngineById,
  type SearchEngineId,
} from "@browser-deck/core/search/web-search";
import { cn } from "@browser-deck/ui/cn";
import { ChevronDownIcon } from "@browser-deck/ui/primitives/ChevronDownIcon";
import { MenuPanel, useDropdown } from "@browser-deck/ui/primitives/Menu";
import { useSound } from "@browser-deck/ui/sound/SoundContext";

/** Only the tab under the search, or every tab without an engine of its own. */
export type SearchEngineScope = "tab" | "default";

export interface SearchEnginePickerProps {
  engineId: SearchEngineId;
  scope: SearchEngineScope;
  onChange: (engineId: SearchEngineId) => void;
  disabled?: boolean;
}

/**
 * The left end of the search bar: the current engine, and a menu of the rest.
 * Shift+Enter in the field opens a site or searches with this engine.
 */
export function SearchEnginePicker({
  engineId,
  scope,
  onChange,
  disabled = false,
}: SearchEnginePickerProps) {
  const { play } = useSound();
  const engine = searchEngineById(engineId);

  const dropdown = useDropdown("[data-testid='zen-search-engine-picker']");

  const choose = (id: SearchEngineId) => {
    dropdown.close();
    if (id === engineId) return;
    play("tick");
    onChange(id);
  };

  return (
    <div class="relative shrink-0" data-testid="zen-search-engine-picker">
      <button
        type="button"
        data-testid="zen-search-engine"
        aria-label={`Search engine: ${engine.name}. Shift+Enter opens a site or searches.`}
        aria-haspopup="menu"
        aria-expanded={dropdown.open}
        disabled={disabled}
        class={cn(
          "zs-label zs-label-red inline-flex shrink-0 cursor-pointer items-center gap-[var(--zen-space-1)] leading-none",
          "border-0 bg-transparent p-0 font-[inherit] outline-none",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--zs-red)]",
          disabled && "cursor-not-allowed opacity-50",
        )}
        onClick={dropdown.toggle}
      >
        <span class="select-none">{engine.shortLabel}</span>
        <ChevronDownIcon class="size-[1em] shrink-0" strokeWidth={2.5} roundCaps={false} />
      </button>
      {dropdown.open && (
        <MenuPanel
          align="left"
          class="min-w-[calc(var(--zen-font-size)*10)]"
          data-testid="zen-search-engine-menu"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <p
            class="zs-label m-0 border-0 border-b border-solid border-[var(--zs-hair)] px-[var(--zen-space-2)] pt-[var(--zen-space-1)] pb-[var(--zen-space-2)] whitespace-nowrap text-[var(--zs-ink-3)]"
            data-testid="zen-search-engine-scope"
          >
            {scope === "tab" ? "For this tab" : "For all tabs"}
          </p>
          {SEARCH_ENGINES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="menuitemradio"
              aria-checked={option.id === engine.id}
              class={cn(
                "zs-label cursor-pointer border-0 bg-transparent px-[var(--zen-space-2)] py-[var(--zen-space-1)] text-left font-[inherit]",
                option.id === engine.id ? "text-[var(--zs-red-ink)]" : "text-[var(--zs-ink-2)]",
              )}
              onClick={() => choose(option.id)}
            >
              {option.name}
            </button>
          ))}
        </MenuPanel>
      )}
    </div>
  );
}
