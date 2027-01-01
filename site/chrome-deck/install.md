# Install Chrome Deck

You need Chrome 130 or newer. Chrome Deck is not in the Chrome Web Store yet, so
for now you install it from GitHub.

1. Download `chrome-deck-X.Y.Z-chrome.zip` from the newest
   [Chrome Deck release](https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true).
2. Unzip it into a folder that can stay. Chrome loads the extension from there
   every time it starts.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and pick the folder.

Your open tabs appear in Chrome Deck at once, and tabs you had pinned in Chrome
become pins. Your New Tab page becomes the search.

Wondering if this is safe? Read
[what Load unpacked means](./privacy-and-security#installing-from-github).

## Set your shortcuts

Chrome does not let an extension claim every key. Open
`chrome://extensions/shortcuts` and fill them in. Each line there names its key.

| Press                         | To                                         |
| :---------------------------- | :----------------------------------------- |
| `Alt+F`                       | Open or close the search                   |
| `Alt+S`                       | Open or close the side panel               |
| `Ctrl+W`                      | Close a tab, or unload it when it is a pin |
| `Alt+Shift+→` / `Alt+Shift+←` | Go to the next or previous space           |
| `Alt+R`                       | Rename the current tab                     |
| `Alt+T`                       | Set a timer on the current tab             |
| `Alt+Shift+D`                 | Duplicate the current tab                  |

**Do not skip `Ctrl+W`.** With it, you land on the right tab of the same space.
Without it, Chrome picks the next tab itself, and closes the window with the last
one.

Chrome fills in at most four keys. It never fills in `Ctrl+W`, and on Windows it
keeps `Alt+F` for its own menu. Until every key is set, the search reminds you:

<Shot name="shortcut-notice" alt="The Shortcuts not set bar, naming the missing keys" />

## Pick your preset

The first time you open the search, it asks how much you want to see, from
**Simple** to **Dev**. Not sure? Take **Enhanced**.
[You can change it at any time](./settings#complexity).

Then a short [tutorial](./settings#tutorial) shows you what that preset has.

## Pin the toolbar button

Click the puzzle piece in Chrome's toolbar and pin the button. A click on it
opens Settings. On pages where Chrome allows no extensions, `Alt+F` opens a small
search under it.

## Update

Unzip the new release over the same folder, then click the reload arrow on the
extension's card in `chrome://extensions`. Your tabs and settings stay.

What is new in each version is in the [release notes](./releases). Chrome Deck does
not check for new versions yet. To hear about them, choose
**Watch → Custom → Releases** on
[GitHub](https://github.com/SanderCokart/browser-deck).
