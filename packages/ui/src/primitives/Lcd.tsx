import type { ComponentChildren } from "preact";
import { cn } from "../cn";

/** A black display well with light text, the same in both themes. */
export function Lcd({
  class: className,
  "data-testid": testId,
  widest,
  children,
}: {
  class?: string;
  "data-testid"?: string;
  /** The longest text it will show: it keeps room for that, whatever it shows now. */
  widest?: string;
  children?: ComponentChildren;
}) {
  return (
    <div class={cn("zs-lcd", className)} data-testid={testId} data-widest={widest}>
      {children}
    </div>
  );
}
