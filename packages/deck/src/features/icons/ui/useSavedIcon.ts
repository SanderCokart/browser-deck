import { useEffect, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import {
  CUSTOM_ICONS_KEY,
  parseCustomIcons,
  parseSavedIcons,
  parseZenIcons,
  SAVED_ICONS_KEY,
  ZEN_ICONS_KEY,
} from "../model/saved-icons";

/**
 * One stored map shared by every icon on the page: read when the first one
 * shows, so a page without such icons never reads it.
 */
function sharedMap<T>(key: string, parse: (raw: unknown) => Record<string, T>) {
  let value: Record<string, T> | undefined;
  const listeners = new Set<() => void>();
  const update = (raw: unknown) => {
    value = parse(raw);
    for (const listener of listeners) listener();
  };
  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === "local" && key in changes) update(changes[key]?.newValue);
  };
  const subscribe = (listener: () => void) => {
    if (listeners.size === 0) {
      browser.storage.onChanged.addListener(onChanged);
      browser.storage.local
        .get(key)
        .then((stored) => update(stored[key]))
        .catch((error: unknown) => debugError(`Could not read ${key}:`, error));
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) browser.storage.onChanged.removeListener(onChanged);
    };
  };

  /** Undefined until storage has been read. */
  return function useSharedMap(wanted = true): Record<string, T> | undefined {
    const [, redraw] = useState({});
    useEffect(() => (wanted ? subscribe(() => redraw({})) : undefined), [wanted]);
    return wanted ? value : undefined;
  };
}

export const useSavedIcons = sharedMap(SAVED_ICONS_KEY, parseSavedIcons);
export const useZenIcons = sharedMap(ZEN_ICONS_KEY, parseZenIcons);
export const useCustomIcons = sharedMap(CUSTOM_ICONS_KEY, parseCustomIcons);
