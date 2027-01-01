# Pins, spaces and folders

These work the same in the [side panel](./side-panel) and the [search](./search).

## Pins

A pin remembers its page. Close it, and it unloads and goes back to that page,
even if you had browsed somewhere else in it. After Chrome restarts, pins and
essentials go back to that page too. Opening another window beside one that is
already open leaves them on the page they had.

- **Browsed away in it?** The first `Ctrl+W` takes you back to its page, the next one
  unloads it. Where that page sends you by itself, such as a login, counts as its page.
- **To unload it:** `Ctrl+W`, a middle-click, the button on its row, or **Unload**
  in its menu.
- **To remove it for good:** **Close** in its menu.
- **To change its page:** **Edit pinned URL**, or **Replace pinned URL with
  current** to use the page it shows now.

<Shot name="pinned-url" alt="Editing the page a pin remembers" />

Tabs you had pinned in Chrome become pins by themselves.

## Essentials

Essentials are up to twelve tiles above every space, for pages such as your mail
and calendar. Drag a tab onto them, or choose **Add to essentials** in its menu.
They remember their page like pins do. [Commands](./filters-and-commands#commands)
that open, close, delete or move tabs leave them alone.

## Spaces

A space is a separate set of pins, folders and tabs: work, home, a side project.
A window shows one space at a time. Switching closes nothing, and coming back
returns you to the tab you were on. With nothing open in a space you get a New Tab
page: switching never loads a tab by itself.

- **Switch:** click its icon, or press `Alt+Shift+→` or `Alt+Shift+←`.
- **Add:** the **+** after the last icon.
- **Change:** right-click its icon for the name, icon, theme, or to delete it with
  everything in it.

<Clip name="space-switch" alt="Switching between spaces that each have their own theme" />

**Theme.** Give a space its own colour and add grain, grit, dots or lines. It shows
in the side panel and the search, and the text turns light or dark to match.
Nothing is kept until you press **Save**, and **Use default** goes back.

<Clip name="space-theme" alt="Choosing a colour and a texture for a space" />

**Icon.** Pick one of [Lucide](https://lucide.dev)'s 2,212 line icons, an emoji, or
an image of your own (PNG, JPG, WebP or SVG).

<Clip name="icon-picker" alt="Searching the icon picker for a space" />

## Folders

A folder above the divider holds pins. A folder below it holds normal tabs.
A folder can hold other folders, up to five deep, and sit anywhere between tabs.

<Clip name="folder-nest" alt="Dragging a folder into another one, and a tab into the folder inside it" />

Click a folder to fold it. In the side panel the tab you are on stays visible under
it, and so do tabs you were on since you folded it. Hover the folder and click **–**
to unload them. **Collapse all** in the search folds every folder at once.

<Clip name="folder-collapse" alt="Collapse all folding every folder, then Expand all" />

Right-click a folder and pick **New tab in folder** to open a New Tab page: the page
you go to from there becomes a tab of that folder. The same menu lets you rename the
folder, make a **New subfolder** (in the side panel), move it across the divider, unload its tabs, or
delete it. Deleting a folder deletes the folders and tabs in it, after asking.

**Move to folder** in a tab's menu lists the folders of the space, and **New
folder…** makes one.

<Shot name="tab-move-to-folder" alt="The Move to folder menu" />

## Several tabs at once

`Ctrl`-click tabs to pick them, or `Shift`-click to pick a range. Then right-click
one of them. The menu acts on all of them: close, unload, pin, reload, duplicate,
move to a folder, bookmark, or **Copy links**, which puts one address per line on
the clipboard.

<Clip name="copy-links" alt="Picking several tabs and copying their links" />

Each space remembers its own pick.

**Duplicate** (`Alt+Shift+D` for the current tab) keeps a tab's name and its own host overrides. It does not copy the
Back history, timer, todo, tags or colour.

<!--@include: ../_shared/reuse.md-->

Unloaded tabs are found too, and load when you land on them. Two addresses that
differ only after the `#` count as the same page.
