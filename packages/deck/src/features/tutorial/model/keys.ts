/** What a text can name a key for, as `{search}`. */
export type TourKey =
  | "search"
  | "sidePanel"
  | "nextSpace"
  | "previousSpace"
  | "rename"
  | "timer"
  | "duplicate";

export interface TourShortcut {
  /** The command in the manifest; left out for a key that is the browser's own. */
  command?: string;
  /** Shown while no key is set: what Deck suggests, or the browser starts with. */
  fallback: string;
}

export type TourShortcuts = Partial<Record<TourKey, TourShortcut>>;
/** The keys set right now, as the browser writes them. */
export type SetKeys = Partial<Record<TourKey, string>>;

const ARROWS: Record<string, string> = { Right: "→", Left: "←", Up: "↑", Down: "↓" };

/** "Alt+Shift+Right" or "Alt+Shift+Right Arrow", as browsers say it, the way the rest of Deck writes it. */
export const shownKey = (shortcut: string): string =>
  shortcut
    .split("+")
    .map((part) => part.trim())
    .map((part) => ARROWS[part.replace(/ Arrow$/, "")] ?? part)
    .join("+");

/** The keys of Deck's commands that have one. */
export function setKeys(
  shortcuts: TourShortcuts,
  commands: readonly { name?: string; shortcut?: string }[],
): SetKeys {
  const keys: SetKeys = {};
  for (const [key, { command }] of Object.entries(shortcuts) as [TourKey, TourShortcut][]) {
    const shortcut = command && commands.find((item) => item.name === command)?.shortcut;
    if (shortcut) keys[key] = shownKey(shortcut);
  }
  return keys;
}

/** `{search}` becomes the key that is set, or else the one it starts with. */
export const fillKeys = (text: string, shortcuts: TourShortcuts, set: SetKeys): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const key = name as TourKey;
    return set[key] ?? shortcuts[key]?.fallback ?? whole;
  });
