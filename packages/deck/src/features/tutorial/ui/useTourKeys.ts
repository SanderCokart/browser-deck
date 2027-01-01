import { useEffect, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { setKeys, type SetKeys } from "../model/keys";
import type { TutorialApp } from "../model/steps";

/**
 * The keys that are set now, read again whenever the page comes back into view: the user
 * may have been to the shortcuts page. Undefined until they were read once.
 */
export function useTourKeys({
  shortcuts,
  readOwnKeys,
}: Pick<TutorialApp, "shortcuts" | "readOwnKeys">): SetKeys | undefined {
  const [keys, setSetKeys] = useState<SetKeys>();
  useEffect(() => {
    let alive = true;
    const read = async () => {
      const [commands, own] = await Promise.all([
        typeof browser === "undefined" ? [] : (browser.commands?.getAll?.() ?? []),
        readOwnKeys?.() ?? {},
      ]);
      return { ...setKeys(shortcuts, commands), ...own };
    };
    const refresh = () => {
      void read()
        .catch((error: unknown) => {
          debugError("Could not read the keys for the tutorial:", error);
          return {};
        })
        .then((next) => {
          if (alive) setSetKeys(next);
        });
    };
    refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return keys;
}
