import { BasicSpaceMenu, MenuItem, sendSpaceRequest, type SpaceMenuProps } from "./BasicSpaceMenu";

/** Chrome Deck's right-click menu of a space: the basic one, and deleting it. */
export function SpaceMenu({ canDelete, ...menu }: SpaceMenuProps) {
  const { space, onClose } = menu;
  return (
    <BasicSpaceMenu
      {...menu}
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
