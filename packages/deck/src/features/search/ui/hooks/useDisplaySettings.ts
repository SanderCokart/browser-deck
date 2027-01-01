import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import {
  DEFAULT_DISPLAY_SETTINGS,
  parseDisplaySettings,
  readDisplaySettings,
  saveDisplaySettings,
  subscribeToDisplaySettingsChanged,
  type DisplaySettings,
} from "../../../settings/model/display-settings";

export interface DisplaySettingsState {
  displaySettings: DisplaySettings;
  /** True after the first storage read, even if it fell back to defaults. */
  loaded: boolean;
  /** Apply a change before storage echoes it back. */
  setDisplaySettings: (settings: DisplaySettings) => void;
  /** Shows a change at once and saves it, on top of the latest settings. */
  updateDisplaySettings: (changes: Partial<DisplaySettings>) => void;
}

/** How long storage can take to report a save back to the page that made it. */
const OWN_SAVE_MS = 2_000;

/** Holds the last read settings across remounts, so a reopened search skips the wait. */
export interface DisplaySettingsCache {
  displaySettings?: DisplaySettings;
}

/**
 * Current display settings, kept in sync with the options page. With a cache
 * holding earlier settings, it starts from those, already loaded, and re-reads.
 */
export function useDisplaySettings(cache?: DisplaySettingsCache): DisplaySettingsState {
  const [displaySettings, setState] = useState<DisplaySettings>(
    () => cache?.displaySettings ?? DEFAULT_DISPLAY_SETTINGS,
  );
  // Current between renders too, so two changes in one go both count.
  const latest = useRef(displaySettings);
  const setDisplaySettings = useCallback((next: DisplaySettings) => {
    latest.current = next;
    setState(next);
  }, []);
  /**
   * Saves of `updateDisplaySettings` that storage has yet to report back. It does that late
   * enough to undo a slider that moved on, so those reports are skipped, each of them once.
   */
  const ownSaves = useRef<string[]>([]);
  const isOwnSave = (saved: string) => {
    const at = ownSaves.current.indexOf(saved);
    if (at >= 0) ownSaves.current.splice(at, 1);
    return at >= 0;
  };
  const updateDisplaySettings = useCallback((changes: Partial<DisplaySettings>) => {
    const before = JSON.stringify(parseDisplaySettings(latest.current));
    const next = { ...latest.current, ...changes };
    setDisplaySettings(next);
    const saved = JSON.stringify(parseDisplaySettings(next));
    // One that changes nothing in storage is not reported.
    if (saved !== before) {
      ownSaves.current.push(saved);
      setTimeout(() => isOwnSave(saved), OWN_SAVE_MS);
    }
    void saveDisplaySettings(next).catch((error) =>
      debugError("Could not save display settings:", error),
    );
  }, []);
  const [loaded, setLoaded] = useState(cache?.displaySettings !== undefined);

  useEffect(() => {
    if (cache && loaded) cache.displaySettings = displaySettings;
  }, [cache, loaded, displaySettings]);

  useEffect(() => {
    void readDisplaySettings()
      .then((settings) => {
        setDisplaySettings(settings);
        setLoaded(true);
      })
      .catch((error) => {
        debugError("Could not load display settings:", error);
        setLoaded(true);
      });
    return subscribeToDisplaySettingsChanged((changed) => {
      if (!isOwnSave(JSON.stringify(changed))) setDisplaySettings(changed);
    });
  }, []);

  return { displaySettings, loaded, setDisplaySettings, updateDisplaySettings };
}
