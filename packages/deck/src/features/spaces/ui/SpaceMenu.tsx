import { useState } from "preact/hooks";
import { IconPicker } from "../../icons/ui/IconPicker";
import { BasicSpaceMenu, MenuItem, sendSpaceRequest, type SpaceMenuProps } from "./BasicSpaceMenu";

/**
 * Chrome Deck's right-click menu of a space: the basic one, with its icon and
 * deleting it. Contains the icon picker, so the shared search does not import
 * it: an app hands it in (`spaceMenu` of `SearchApp`).
 */
export function SpaceMenu({ canDelete, ...menu }: SpaceMenuProps) {
  const { space, onClose } = menu;
  const [pickingIcon, setPickingIcon] = useState(false);
  const setIcon = (icon: string) => {
    onClose();
    sendSpaceRequest({ type: "setDeckSpaceIcon", id: space.id, icon });
  };

  if (pickingIcon) {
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
  return (
    <BasicSpaceMenu
      {...menu}
      before={
        <MenuItem
          icon={
            <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />
          }
          onClick={() => setPickingIcon(true)}
        >
          Change icon…
        </MenuItem>
      }
      after={
        canDelete && (
          <>
            <div class="zs-hardware-menu-separator" role="separator" />
            <MenuItem
              icon={<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />}
              onClick={() => {
                const question = `Delete space “${space.name}”? Its tabs and folders are closed too.`;
                const confirmed = window.confirm(question);
                onClose();
                if (confirmed) sendSpaceRequest({ type: "deleteDeckSpace", id: space.id });
              }}
            >
              Delete space
            </MenuItem>
          </>
        )
      }
    />
  );
}
