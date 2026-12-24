import { h, type ComponentChildren } from "preact";
import { cn } from "@browser-deck/ui/cn";
import { parseIconRef } from "../model/icon-ref";
import type { IconNodes } from "../model/saved-icons";
import { useCustomIcons, useSavedIcons, useZenIcons } from "./useSavedIcon";

export function LucideDrawing({ nodes, class: className }: { nodes: IconNodes; class?: string }) {
  return (
    <svg class={cn("zen-icon", className)} viewBox="0 0 24 24" aria-hidden="true">
      {nodes.map(([tag, attributes], index) => h(tag, { key: index, ...attributes }))}
    </svg>
  );
}

/** Zen's icons are filled shapes, where Lucide's are lines. */
export function ZenDrawing({ path, class: className }: { path: string; class?: string }) {
  return (
    <svg class={className} viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/**
 * A stored icon. `class` sizes drawings and images; an emoji is text and takes
 * the size of the text around it, unless `emojiAsDrawing` gives it that box too.
 */
export function DeckIcon({
  icon,
  class: className,
  emojiAsDrawing = false,
  fallback = null,
}: {
  icon: string;
  class?: string;
  emojiAsDrawing?: boolean;
  /** Shown for an image that was deleted. */
  fallback?: ComponentChildren;
}) {
  const ref = parseIconRef(icon);
  const drawings = useSavedIcons(ref.kind === "lucide");
  const images = useCustomIcons(ref.kind === "image");
  const zenIcons = useZenIcons(ref.kind === "zen");

  if (ref.kind === "text") {
    if (!emojiAsDrawing) return <>{ref.text}</>;
    return (
      <svg class={className} viewBox="0 0 24 24" aria-hidden="true">
        <text x="12" y="12" font-size="19" text-anchor="middle" dominant-baseline="central">
          {ref.text}
        </text>
      </svg>
    );
  }
  // An empty box while storage is read, so rows do not jump.
  if (!{ lucide: drawings, image: images, zen: zenIcons }[ref.kind]) {
    return <span class={cn("inline-block", className)} />;
  }
  if (ref.kind === "lucide") {
    const nodes = drawings?.[ref.name];
    return nodes ? <LucideDrawing nodes={nodes} class={className} /> : <>{fallback}</>;
  }
  if (ref.kind === "zen") {
    const path = zenIcons?.[ref.name];
    return path ? <ZenDrawing path={path} class={className} /> : <>{fallback}</>;
  }
  const image = images?.[ref.id];
  return image ? (
    <img src={image.data} alt="" draggable={false} class={cn("object-contain", className)} />
  ) : (
    <>{fallback}</>
  );
}
