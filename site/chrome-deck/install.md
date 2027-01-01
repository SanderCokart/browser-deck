# Install Chrome Deck

You need Chrome 130 or newer.

**[Add it from the Chrome Web Store](https://chromewebstore.google.com/detail/fbfagdcgnkmanphipeceofighmnmdgee)**
and click **Add to Chrome**. Chrome calls it **TabDeck for Google Chrome™**, because
Google does not allow "Chrome" as an extension's name.

Your open tabs appear in Chrome Deck at once, and tabs you had pinned in Chrome
become pins. Your New Tab page becomes the search.

Chrome warns that it can "read and change all your data on all websites". Here is
[why it asks for that](./privacy-and-security#why-it-asks-for-so-much).

### From GitHub

Want a version before the store has it, or no store at all? Take the zip. It is the
same extension, so remove the one from the store first.

1. Download `chrome-deck-X.Y.Z-chrome.zip` from the newest
   [Chrome Deck release](https://github.com/SanderCokart/browser-deck/releases?q=tag%3Achrome-deck%401&expanded=true).
2. Unzip it into a folder that can stay. Chrome loads the extension from there
   every time it starts.
3. Open `chrome://extensions` and turn on **Developer mode**.
4. Click **Load unpacked** and pick the folder.

Read [what Load unpacked means](./privacy-and-security#installing-from-github) first.

## Set your shortcuts

Chrome does not let an extension claim every key. Open
`chrome://extensions/shortcuts` and fill them in. Each line there names its key.

| Press                         | To                                                           |
| :---------------------------- | :----------------------------------------------------------- |
| `Alt+F`                       | Open or close the search                                     |
| `Alt+S`                       | Open or close the side panel                                 |
| `Ctrl+W`                      | Close a tab. A pin goes back to its page first, then unloads |
| `Alt+Shift+→` / `Alt+Shift+←` | Go to the next or previous space                             |
| `Alt+R`                       | Rename the current tab                                       |
| `Alt+T`                       | Set a timer on the current tab                               |
| `Alt+Shift+D`                 | Duplicate the current tab                                    |

**Do not skip `Ctrl+W`.** With it, you land on the right tab of the same space.
Without it, Chrome picks the next tab itself, and closes the window with the last
one.

Chrome fills in at most four keys. It never fills in `Ctrl+W`, and on Windows it
keeps `Alt+F` for its own menu. Until every key is set, the search reminds you:

<Shot name="shortcut-notice" alt="The Shortcuts not set bar, naming the missing keys" />

<!--@include: ../_shared/setup.md-->

## Pin the toolbar button

Click the puzzle piece in Chrome's toolbar and pin the button. A click on it
opens Settings. On pages where Chrome allows no extensions, `Alt+F` opens a small
search under it.

## Update

**From the Web Store** it updates by itself.

**From GitHub,** unzip the new release over the same folder, then click the reload
arrow on the extension's card in `chrome://extensions`. Your tabs and settings stay.
There is no notice of a new version. To hear about them, choose
**Watch → Custom → Releases** on
[GitHub](https://github.com/SanderCokart/browser-deck).

::: warning Installed 1.0.x from GitHub?
Since 1.1.0 every copy has the same fixed id, the one of the Web Store. To Chrome that is
a new extension, so it starts with an empty list, once. Pages you have open appear in it by
themselves. Pins that were not loaded do not, so open the ones you want to keep first.
:::

What is new in each version is in the [release notes](./releases).
