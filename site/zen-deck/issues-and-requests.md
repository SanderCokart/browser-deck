# Issues and requests

If you work with GitHub or GitLab, half your tabs are issues, pull requests and
merge requests, and they all look the same. Zen Deck recognises them and gives them
a place of their own.

<Shot name="issue-navigator" alt="Issues and requests grouped by project and target branch, with labels" />

There is nothing to connect and no token to make. It works from the tabs you
already have open, with the account you are already signed in to.

## What it recognises

- Issues and pull requests on GitHub
- Issues, work items and merge requests on GitLab
- The same on **your own server**, as long as its address has `github` or `gitlab`
  in it, such as `gitlab.example.com`

In every preset, start a search with `#` for issues or `!` for requests.
`ref:#123` shows an issue together with the requests that belong to it.

## Names

Press `Alt+R` on a ticket and its tab gets a clear name, in Zen's sidebar too:

| Page                             | Name                              |
| :------------------------------- | :-------------------------------- |
| An issue                         | `ISSUE: #123 - Fix the search`    |
| A pull request                   | `PR: #45 - Improve tab search`    |
| A merge request that closes #123 | `MR: #123 - !88 - Host overrides` |

The editor opens after that, so you can still change it.

## The navigator

The Dev preset adds a list beside your tabs, grouped by project. Requests are
grouped by the branch they merge into.

<Shot name="concept-dev" alt="The deck with the issue navigator on the right" />

**Sort and narrow.** Sort by number or by how recently you used the tab, and show
only issues, only requests or only todos.

<Clip name="issue-sort" alt="Sorting the navigator by number and by recent use" />

**File them into folders.** The organise button moves issue and request tabs into
Zen folders, either in the order of the list or together with the issue they belong
to. Zen Deck finds that link in the request itself, in text such as "Closes #123".

<Clip name="organize-tabs" alt="Filing issue and request tabs into Zen folders" />

Rather keep them between your other tabs? Turn off **Auto-detect** under **Issues**
in Settings.

## Labels and branches

Labels come from the page itself, with their own colours. Your
[own tags](./mark-tabs#tags) sit beside them. Each request shows its target branch.

<Shot name="issue-tags" alt="Labels and tags on issue rows" />

## Everything else works on them too

A colour for what is waiting on review. A timer for the pipeline: `>timer 20m`. A
todo for the one you still have to answer. And one command to clean up afterwards:
`>close * gitlab`.
