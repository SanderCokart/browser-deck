import { TooltipFor, useTooltip } from "@browser-deck/ui/primitives/Tooltip";
import { useSound } from "@browser-deck/ui/sound/SoundContext";
import { useTagSearch } from "../../../tags/ui/TagContext";
import type { ForgeLabel } from "../../model/forge-labels";

/**
 * The GitHub/GitLab labels an issue or request page showed, drawn like the
 * custom tag chips on the same line, in the label's own colour. They are read
 * off the page, so they have no close key: change them on GitHub or GitLab.
 */
export function ForgeLabelChips({ labels }: { labels?: readonly ForgeLabel[] }) {
  if (!labels?.length) return null;
  return (
    <>
      {labels.map((label) => (
        <ForgeLabelChip key={label.name} label={label} />
      ))}
    </>
  );
}

/** Right-click searches by it, as on a custom tag. */
function ForgeLabelChip({ label }: { label: ForgeLabel }) {
  const search = useTagSearch();
  const { play } = useSound();
  const tooltip = useTooltip();
  return (
    <span
      class="zs-tag-chip"
      style={{ "--zs-tag-color": label.color ?? "var(--zs-ink-3)" }}
      data-testid="zen-forge-label"
      onMouseEnter={(event) => tooltip.showAfterPause(event.currentTarget)}
      onMouseLeave={tooltip.hide}
      onContextMenu={(event) => {
        if (!search) return;
        // Its own menu replaces the row's tab menu.
        event.preventDefault();
        event.stopPropagation();
        tooltip.hide();
        play("tick");
        search(label.name);
      }}
    >
      <span class="min-w-0 truncate">{label.name}</span>
      <TooltipFor
        tooltip={tooltip}
        content={search ? `Right-click to search tag:${label.name}` : label.name}
      />
    </span>
  );
}
