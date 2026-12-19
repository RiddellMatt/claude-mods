# claude-mods

Claude Code mods for running many sessions at once.

| Mod | What it does |
| --- | --- |
| [session-board](session-board/) | Side pane of all your sessions: which wait on your answer, which have a PR to merge, which are working, stalled or finished |
| [usage-meter](usage-meter/) | Context, rate limits and cost in the status line, with warnings at 80% and 95% |
| [cheap-scouts](cheap-scouts/) | Search and fetch subagents run on Haiku to save limits (`/cheap-scouts` toggles) |

## Install

At the prompt of a terminal session:

```
/plugin install session-board --marketplace RiddellMatt/claude-mods
/plugin install usage-meter --marketplace RiddellMatt/claude-mods
/plugin install cheap-scouts --marketplace RiddellMatt/claude-mods
```

Answer `y` to add the marketplace, then pick a scope. From a shell: `claude plugin install <mod> --marketplace RiddellMatt/claude-mods`.

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `RiddellMatt/claude-mods`, then Add plugin.

A private repository installs only where your machine has a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).

## Tests

`claude plugin test <mod>` runs each mod's tests; `claude plugin validate <mod>` checks it.
