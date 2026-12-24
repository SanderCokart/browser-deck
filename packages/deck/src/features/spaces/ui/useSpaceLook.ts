import { useEffect, useState } from "preact/hooks";
import type { SpaceInfo } from "../../../shared/types";
import { sameLook, type SpaceLook } from "../model/space-look";

/** A look being tried out for a space; an undefined `look` is the theme's own. */
export interface LookPreview {
  spaceId: string;
  look: SpaceLook | undefined;
}

/**
 * The look to paint: the one being tried out in the dialog, else that of the
 * space on screen. A saved preview stays until the space itself has caught up,
 * so the frame does not flash back in between.
 */
export function useSpaceLook(spaces: readonly SpaceInfo[]) {
  const [preview, setPreview] = useState<LookPreview>();
  useEffect(() => {
    if (!preview) return;
    const space = spaces.find((candidate) => candidate.id === preview.spaceId);
    if (!space || sameLook(space.look, preview.look)) setPreview(undefined);
  }, [spaces, preview]);
  const look = preview ? preview.look : spaces.find((space) => space.isActive)?.look;
  return { look, setPreview };
}
