# Filters and commands

Find exactly the tabs you mean, then do something with all of them.

<!--@include: ../_shared/filters-and-commands.md-->

| Command             | What it does                                                                                                |
| :------------------ | :---------------------------------------------------------------------------------------------------------- |
| `>open`             | Open the tab. `>open * space:Work` opens every tab in Work, and shows the last                              |
| `>close`            | Unload the tab. It stays in the list                                                                        |
| `>delete`           | Remove the tab from the list, pins too                                                                      |
| `>reload`           | Reload the tab, or load it                                                                                  |
| `>group`            | Put the tabs in a folder: `>group Google -- Work` puts "Google" tabs in Work. Makes it if it does not exist |
| `>space`            | Move the tabs to a space: `>space -- Trips`. Makes it if it does not exist                                  |
| `>todo` / `>done`   | Mark the tab as a todo, or as done                                                                          |
| `>timer`            | Set a timer: `>timer 20m`, `>timer every 25 minutes`                                                        |
| `>alarm`            | A timer without a tab: `>alarm stretch in 20m`                                                              |
| `>dedupe`           | Delete extra copies of the same page                                                                        |
| `>fold` / `>unfold` | Fold or open every folder                                                                                   |
| `>clear-todos`      | Clear every todo                                                                                            |

<!--@include: ../_shared/commands-after.md-->
