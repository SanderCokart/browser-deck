import * as v from "valibot";
import {
  spaceLookSchema,
  type SpaceLook,
} from "@browser-deck/deck/features/spaces/model/space-look";
import type { SpaceInfo } from "@browser-deck/deck/shared/types";

/** Space id → its theme. Zen owns the spaces, so what Deck adds to them is kept here. Backed up. */
export const SPACE_LOOKS_STORAGE_KEY = "spaceLooks";

/** The valid looks of a stored map; one bad entry does not cost the others. */
export function parseSpaceLooks(raw: unknown): Record<string, SpaceLook> {
  if (raw == null || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).flatMap(([id, value]) => {
      const parsed = v.safeParse(spaceLookSchema, value);
      return parsed.success ? [[id, parsed.output] as const] : [];
    }),
  );
}

export function mergeSpaceLooks(
  spaces: SpaceInfo[],
  looks: Record<string, SpaceLook>,
): SpaceInfo[] {
  return spaces.map((space) => {
    const look = looks[space.id];
    return look ? { ...space, look } : space;
  });
}

export async function readSpaceLooks(): Promise<Record<string, SpaceLook>> {
  const stored = await browser.storage.local.get(SPACE_LOOKS_STORAGE_KEY);
  return parseSpaceLooks(stored[SPACE_LOOKS_STORAGE_KEY]);
}

let lastWrite: Promise<void> = Promise.resolve();

/**
 * Keeps a space's look, or forgets it when there is none. Looks of deleted
 * spaces stay: they are tiny, and a window can list fewer spaces than exist,
 * so a missing space is no proof that it is gone.
 */
export function saveSpaceLook(spaceId: string, look: SpaceLook | undefined): Promise<void> {
  // One at a time: two saves at once would each write back the map without the other.
  const write = lastWrite.then(async () => {
    const { [spaceId]: _previous, ...others } = await readSpaceLooks();
    await browser.storage.local.set({
      [SPACE_LOOKS_STORAGE_KEY]: look ? { ...others, [spaceId]: look } : others,
    });
  });
  lastWrite = write.catch(() => undefined);
  return write;
}
