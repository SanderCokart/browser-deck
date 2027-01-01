# Install Zen Deck

Zen Deck works in [Zen Browser](https://zen-browser.app/) only. It cannot be on
Mozilla's add-on site, because it uses parts of Zen that ordinary add-ons may not
touch. So you change two settings in Zen once, and then install a file.

1. Download `zen-deck-vX.Y.Z-firefox.zip` from the
   [latest release](https://github.com/SanderCokart/browser-deck/releases/latest).
2. Open `about:config` in Zen and set:

   | Setting                          | Value   | Why                                                    |
   | :------------------------------- | :------ | :----------------------------------------------------- |
   | `extensions.experiments.enabled` | `true`  | Lets Zen Deck work with Zen's spaces, folders and pins |
   | `xpinstall.signatures.required`  | `false` | Lets Zen install a file that Mozilla has not signed    |

   ::: warning These apply to every add-on
   Not only to Zen Deck. Read
   [what that means](./privacy-and-security#the-two-settings-in-aboutconfig) first.
   :::

3. Restart Zen.
4. Open `about:addons`, click the gear, choose **Install Add-on From File…** and
   pick the zip.

## Shortcuts

| Press   | To                                                          |
| :------ | :---------------------------------------------------------- |
| `Alt+F` | Open the search                                             |
| `Alt+T` | Set a timer on the current tab                              |
| `Alt+R` | Name the current tab. Issues and requests are named for you |

They work right away. Change them in `about:addons` → gear → **Manage Extension
Shortcuts**.

## Pick your preset

The first time you press `Alt+F`, the search asks how much you want to see, from
**Simple** to **Dev**. Not sure? Take **Enhanced**.
[You can change it at any time](./settings#complexity).

Then a short [tutorial](./settings#tutorial) shows you what that preset has.

## Update

Zen Deck looks for a new version every few hours. When there is one, a notice
appears at the bottom of the search. Click it and choose **Install now**. Your
settings are kept, and nothing is installed until you click. What is new in each
version is in the [release notes](./releases).

<Shot name="status-bar-update" alt="A newer release in the status bar, with install, download and release notes" />

On 5.6.0 or older? Install the latest version by hand once, with the steps above.
This project moved to a new address, which those versions do not know.
