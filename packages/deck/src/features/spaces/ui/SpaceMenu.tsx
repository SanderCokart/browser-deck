import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import type { ExtensionRequest } from "../../../shared/messaging/protocol";
import { sendExtensionMessage } from "../../../shared/messaging/client";
import type { SpaceInfo } from "../../../shared/types";
import { IconPicker } from "../../icons/ui/IconPicker";
import { TextPromptDialog } from "../../search/ui/components/TextPromptDialog";
import { isPlainLook } from "../model/space-look";
import { SpaceLookDialog } from "./SpaceLookDialog";
import type { LookPreview } from "./useSpaceLook";
import { useClampedPosition } from "../../search/ui/hooks/useClampedPosition";

export interface SpaceMenuProps {
  space: SpaceInfo;
  x: number;
  y: number;
  /** The last space cannot be deleted. */
  canDelete: boolean;
  /** Paints a look before it is saved; undefined stops that. */
  onPreviewLook: (preview: LookPreview | undefined) => void;
  /** The menu, or the dialog it opened, is done. */
  onClose: () => void;
}

/**
 * The right-click menu of a Deck space, with the dialogs behind it: change its
 * icon or frame, rename it, delete it. Contains the icon picker, so the shared search
 * does not import it: an app hands it in (`spaceMenu` of `SearchApp`).
 */
export function SpaceMenu({ space, x, y, canDelete, onPreviewLook, onClose }: SpaceMenuProps) {
  const [step, setStep] = useState<"menu" | "icon" | "look" | "rename">("menu");
  const [name, setName] = useState(space.name);

  const send = (request: ExtensionRequest) => {
    onClose();
    void sendExtensionMessage(request).catch((error: unknown) =>
      debugError("Could not change the space:", error),
    );
  };
  const setIcon = (icon: string) => send({ type: "setDeckSpaceIcon", id: space.id, icon });

  if (step === "icon") {
    return (
      <IconPicker
        title={`Icon for ${space.name}`}
        value={space.icon}
        onCancel={onClose}
        onPick={setIcon}
        onClear={space.icon ? () => setIcon("") : undefined}
      />
    );
  }
  if (step === "look") {
    return (
      <SpaceLookDialog
        title={`Theme of ${space.name}`}
        value={space.look}
        onPreview={(look) => onPreviewLook({ spaceId: space.id, look })}
        onCancel={() => {
          onPreviewLook(undefined);
          onClose();
        }}
        onSave={(chosen) => {
          const look = isPlainLook(chosen) ? undefined : chosen;
          onPreviewLook({ spaceId: space.id, look });
          onClose();
          void sendExtensionMessage({
            type: "setDeckSpaceLook",
            id: space.id,
            ...(look ? { look } : {}),
          }).catch((error: unknown) => {
            onPreviewLook(undefined);
            debugError("Could not save the space's frame:", error);
          });
        }}
      />
    );
  }
  if (step === "rename") {
    return (
      <TextPromptDialog
        title="Rename space"
        fieldLabel="Name"
        value={name}
        error={null}
        onChange={setName}
        onCancel={onClose}
        onSubmit={(raw) => {
          const cleaned = raw.trim().replace(/\s+/g, " ");
          if (cleaned) send({ type: "renameDeckSpace", id: space.id, name: cleaned });
          else onClose();
        }}
      />
    );
  }
  return (
    <Menu x={x} y={y} onClose={onClose}>
      <MenuItem
        icon={
          <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
        }
        onClick={() => setStep("icon")}
      >
        Change icon…
      </MenuItem>
      <MenuItem
        icon={
          <path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.5.3-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10zM7.5 12h.01M10 7.5h.01M15 7.5h.01" />
        }
        onClick={() => setStep("look")}
      >
        Change theme…
      </MenuItem>
      <MenuItem
        icon={<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" />}
        onClick={() => setStep("rename")}
      >
        Rename…
      </MenuItem>
      {canDelete && (
        <>
          <div class="zs-hardware-menu-separator" role="separator" />
          <MenuItem
            icon={<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />}
            onClick={() => {
              const question = `Delete space “${space.name}”? Its tabs and folders are closed too.`;
              if (window.confirm(question)) send({ type: "deleteDeckSpace", id: space.id });
              else onClose();
            }}
          >
            Delete space
          </MenuItem>
        </>
      )}
    </Menu>
  );
}

/** Closes on a press elsewhere, on Escape, and when the window loses focus. */
function Menu({
  x,
  y,
  onClose,
  children,
}: {
  x: number;
  y: number;
  onClose: () => void;
  children: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useClampedPosition(ref, x, y);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (!event.composedPath().includes(ref.current!)) close.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close.current();
    };
    const onBlur = () => close.current();
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <div
      ref={ref}
      class="zs-menu zs-hardware-menu fixed z-50"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      role="menu"
      data-testid="zen-space-menu"
    >
      {children}
    </div>
  );
}

function MenuItem({
  icon,
  onClick,
  children,
}: {
  icon: ComponentChildren;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button type="button" class="zs-hardware-menu-item w-full" role="menuitem" onClick={onClick}>
      <svg
        class="zen-icon size-[var(--zen-icon-md)] shrink-0"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        {icon}
      </svg>
      {children}
    </button>
  );
}
