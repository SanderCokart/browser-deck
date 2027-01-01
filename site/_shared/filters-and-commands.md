## Filters

Add these to a search to narrow it. They complete as you type, and you can
combine them with each other and with normal words.

| Type      | Example            | Keeps                                         |
| :-------- | :----------------- | :-------------------------------------------- |
| `status:` | `status:green`     | That colour. `none` for no colour             |
| `is:`     | `is:todo`          | `essential`, `pinned`, `todo` or `timer` tabs |
| `space:`  | `space:Work`       | Tabs in that space                            |
| `in:`     | `in:Product`       | Tabs in that folder                           |
| `timer:`  | `timer:on`         | Tabs with a timer. `off` for those without    |
| `tag:`    | `tag:Bug,"my tag"` | Rows with all of those tags                   |
| `ref:`    | `ref:#123`         | An issue and the requests that belong to it   |
| `-word`   | `-draft`           | Everything without that word                  |

Every word has to match: `gitlab docs` keeps what has both.

<Clip name="query-operator" alt="Completing the status filter" />

Hide what you do not want to see with a minus:

<Clip name="query-exclude" alt="Hiding titles that contain a word" />

## Commands

Type `>` to do something with the tabs you found. `Shift+Enter` runs it, and
`Enter` still opens the highlighted tab.

- `>close` acts on the highlighted tab.
- `>close * search` acts on **every** tab that matches "search".
- `>close * gitlab docs` needs both words in a tab.

Before you run it, the list changes to show exactly which tabs it will touch.

<Clip name="command-close" alt="Typing a close command and running it on every match" />
