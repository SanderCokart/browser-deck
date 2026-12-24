import { h, type ComponentChildren } from "preact";
import { cn } from "@browser-deck/ui/cn";
import { parseIconRef } from "../model/icon-ref";
import type { IconNodes } from "../model/saved-icons";
import { useCustomIcons, useSavedIcons } from "./useSavedIcon";

export function LucideDrawing({ nodes, class: className }: { nodes: IconNodes; class?: string }) {
  return (
    <svg class={cn("zen-icon", className)} viewBox="0 0 24 24" aria-hidden="true">
      {nodes.map(([tag, attributes], index) => h(tag, { key: index, ...attributes }))}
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
  if (!(ref.kind === "lucide" ? drawings : images)) {
    return <span class={cn("inline-block", className)} />;
  }
  if (ref.kind === "lucide") {
    const nodes = drawings?.[ref.name];
    return nodes ? <LucideDrawing nodes={nodes} class={className} /> : <>{fallback}</>;
  }
  const image = images?.[ref.id];
  return image ? (
    <img src={image.data} alt="" draggable={false} class={cn("object-contain", className)} />
  ) : (
    <>{fallback}</>
  );
}
