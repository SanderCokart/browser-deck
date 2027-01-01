import type { ComponentChildren, JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { TooltipLegend, useTooltip, type TooltipAnchor } from "@browser-deck/ui/primitives/Tooltip";

export type TooltipButtonProps = Omit<
  JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  "title" | "class"
> & {
  /** The accessible name. Also the tooltip text unless `tooltip` says more. */
  label: string;
  tooltip?: ComponentChildren;
  class?: string;
  /** Keeps the tooltip open, also without the pointer on the button. */
  open?: boolean;
};

/** The button can still move while the search opens, and the tooltip goes with it. */
const FOLLOW_MS = 100;

function useHeldOpen(open: boolean) {
  const ref = useRef<HTMLButtonElement>(null);
  const [held, setHeld] = useState<TooltipAnchor | null>(null);
  useLayoutEffect(() => {
    const button = ref.current;
    if (!open || !button) return;
    const container = button.closest("[data-zen-ui]") ?? document.body;
    const follow = () => {
      const rect = button.getBoundingClientRect();
      setHeld((now) =>
        now && now.rect.left === rect.left && now.rect.top === rect.top ? now : { rect, container },
      );
    };
    follow();
    const timer = setInterval(follow, FOLLOW_MS);
    return () => {
      clearInterval(timer);
      setHeld(null);
    };
  }, [open]);
  return { ref, held };
}

/**
 * An icon button with a Spec-01 hardware tooltip: a small LCD above the key
 * whose characters print in on hover. The legend is portalled to the search
 * surface's root and fixed to the viewport, so a row's `overflow-hidden`, its
 * paint containment and the column's scroll area cannot clip it. It shows on
 * hover, after a short pause so a fast pass does not spawn one per row, on
 * keyboard focus immediately, and hides once the button is clicked.
 */
export function TooltipButton({
  label,
  tooltip,
  class: className,
  children,
  onClick,
  onFocus,
  onBlur,
  onMouseEnter,
  onMouseLeave,
  open = false,
  "aria-label": ariaLabel,
  ...rest
}: TooltipButtonProps) {
  const { anchor, show, hide, showAfterPause } = useTooltip();
  const { ref, held } = useHeldOpen(open);
  const shown = held ?? anchor;

  return (
    <>
      <button
        type="button"
        {...rest}
        ref={ref}
        aria-label={ariaLabel ?? label}
        class={className}
        onMouseEnter={(event) => {
          showAfterPause(event.currentTarget);
          onMouseEnter?.(event);
        }}
        onMouseLeave={(event) => {
          hide();
          onMouseLeave?.(event);
        }}
        onFocus={(event) => {
          show(event.currentTarget);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          hide();
          onBlur?.(event);
        }}
        onClick={(event) => {
          hide();
          onClick?.(event);
        }}
      >
        {children}
      </button>
      {shown && <TooltipLegend content={tooltip ?? label} anchor={shown} />}
    </>
  );
}
