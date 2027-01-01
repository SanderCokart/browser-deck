# Questions and limits

## Questions

### Is this more than Chrome's own tab search?

Yes. Chrome's finds an open tab. Chrome Deck also keeps tabs, names them, filters
them, acts on many at once, and has your issues, todos and timers beside them.
[See the list](./).

### Do I have to be a developer?

No. Start with the Simple or Enhanced [preset](./settings#complexity) and you will
never see an issue or a hostname.

### Do I have to give up Chrome's tabs?

No. The search works on its own. The side panel is there for when you want to
[leave them behind](./side-panel#leave-chromes-tabs-behind).

### What happens to my tabs if I remove it?

Tabs that are loaded stay open in Chrome. Everything else, such as unloaded pins,
spaces, folders and names, is deleted with the extension.
[Export](./settings#move-to-another-browser-or-account) first to keep them.

### Does it sync between computers?

Your settings can, between browsers with the same Google account:
[turn on sync](./settings#sync-your-settings). Tabs and spaces do not. An
[export file](./settings#move-to-another-browser-or-account) moves everything, also to
another account.

### Does it work in Incognito?

Only the small search does, and only after you turn on **Allow in Incognito** on
the extension's details page.

## Known limits

Most of these are limits of what Chrome lets an extension do.

- **Chrome's tab strip stays visible.** An extension cannot hide it.
- **Tab names show in Chrome Deck only,** not in Chrome's strip.
- **The search cannot cover `chrome://` pages or the Web Store.** The small search
  opens there instead.
- **A pin you open loads its page again.** What you typed in a form on it is gone.
- **Installed from GitHub, it does not update itself.** [From the Web Store](./install) it
  does.
- **[Host overrides](./host-overrides)** need a helper program for `https://` and
  for single tabs.
