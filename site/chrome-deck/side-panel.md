# The side panel

`Alt+S` opens your tab list beside the page. It has what Chrome's own tabs lack:
spaces, folders, and pins that stay when you close them.

<Shot name="chrome-sidebar" alt="Chrome with the side panel open: essentials, pinned folders, the divider with Clear, normal tabs and the space bar" />

| Part            | What it is                                                       |
| :-------------- | :--------------------------------------------------------------- |
| **Essentials**  | Tiles for the pages you always want, shared by every space       |
| **Pins**        | Tabs and folders this space keeps, above the divider             |
| **Divider**     | **Clear** at its right end closes every normal tab, after asking |
| **Normal tabs** | What you are working on now                                      |
| **Space bar**   | One icon per space. Click to switch, **+** to add one            |

**A dimmed tab is unloaded.** It has no Chrome tab and uses no memory, but it
keeps its page, name, timers, todos and colour. Click it to load it again.

## Leave Chrome's tabs behind

Chrome keeps every tab in one row. The more you open, the smaller they get, and
closing one means losing it. So you keep them all open, just in case.

Chrome Deck splits that in two. **The list is what you want to keep. A Chrome tab
is only what you are using right now.** That works best when the side panel is the
one place you look for tabs:

1. **Keep the panel open** with `Alt+S`.
2. **Use Chrome's horizontal tabs.** If you switched to vertical tabs, right-click
   that list and choose **Show tabs at the top** (the wording differs per Chrome
   version), or fold it to icons. Otherwise you look at two lists, and Chrome's
   knows nothing about your spaces and pins.
3. **Set `Ctrl+W`** at `chrome://extensions/shortcuts`.
4. **Use spaces and folders** in place of tab groups and extra windows.

Chrome's strip stays at the top, because an extension cannot hide it. It shows
what is loaded right now. Prefer Chrome's tabs? That is fine: the search works
just as well with the panel closed.

## Drag to organise

<Clip name="sidebar-drag" alt="Dragging a tab above the divider, then into a folder" />

A line between two rows shows where the tab will land.

- **Across the divider** pins or unpins it.
- **On a folder** puts it inside; at the top or bottom edge of the folder, next to
  it. A folder can be dragged too, [into another folder as well](./organise#folders).
- **To the very top** makes it an essential. Drag the tile back out to undo that.
- **On a space icon** moves it to that space. Hold it there for half a second to
  go along with it.

All of this works in the search as well, except the space icons, which it does not
have. It lists every space, so a tab or folder dropped next to a row of another space
moves to that space.

## Split view

Two tabs side by side, made by dragging as in Zen:

<Clip name="split-view" alt="Dropping a tab on another one opens both side by side, and the button separates them" />

1. Drag a tab onto the **middle** of another one. A place opens beside that tab, left or
   right, whichever half you point at. Near the top or bottom edge of a row you get the
   line, and the tab only moves.
2. Let go. Both tabs are on screen next to each other, and share one row in the panel.

Click either half to bring both back. You can also pick two tabs with `Ctrl`-click and
choose **Open in split view** in the menu.

To undo it, drag one half out to where you want it, or point at the pair and press the
button at its right end. Separating them in Chrome itself works too. To move the pair as
one, drag it by that button.

This uses Chrome's own split view, so it needs Chrome 155 or newer. Set the width of each
side in Chrome. Essentials cannot be split.

## Right-click

Tabs, folders, spaces and the empty area each have their own menu.

<Shot name="sidebar-tab-menu" alt="The tab menu in the side panel" width="331" />

The menu of the empty area makes new tabs and folders, and has **Reopen closed
tab**. That also brings back tabs that were unloaded when you closed them.

<Shot name="sidebar-background-menu" alt="The menu of the empty area" width="230" />

## Keyboard

| Key             | Does                                     |
| :-------------- | :--------------------------------------- |
| `↑` `↓` `Enter` | Move, and open the tab                   |
| `Ctrl+A`        | Pick every visible tab                   |
| `Delete`        | Close the picked tabs, **pins included** |
| `Escape`        | Clear the pick                           |
