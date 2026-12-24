import type { ComponentChildren, JSX } from "preact";
import "../hardware/dialog.css";

export function Dialog({
  title,
  children,
  actions,
  onSubmit,
  clearBackdrop = false,
  wide = false,
}: {
  title: string;
  children: ComponentChildren;
  actions: ComponentChildren;
  onSubmit: JSX.GenericEventHandler<HTMLFormElement>;
  /** Leaves what is behind undimmed, for a dialog that changes how that looks. */
  clearBackdrop?: boolean;
  /** More room across, for a dialog with a picker in it. */
  wide?: boolean;
}) {
  return (
    <div data-kit="backdrop" class="zs-dialog-backdrop" data-clear={clearBackdrop ? "" : undefined}>
      <form
        data-kit="dialog"
        class="zs-dialog"
        data-wide={wide ? "" : undefined}
        role="dialog"
        aria-modal="true"
        onSubmit={onSubmit}
      >
        <div data-kit="dialog-surface" class="zs-dialog-surface">
          <h2 data-kit="dialog-title" class="zs-dialog-title">
            {title}
          </h2>
          {children}
          <div data-kit="actions" class="zs-dialog-actions">
            {actions}
          </div>
        </div>
      </form>
    </div>
  );
}
