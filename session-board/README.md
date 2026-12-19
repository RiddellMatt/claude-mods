# session-board

A side pane listing your Claude Code sessions, grouped by what they need from you:

- **Needs your attention**: *Waiting on your answer* (asked within 3 days), *Waiting for you to merge* (PR ready), *Failed*
- **In progress**: *Working*, *Stalled* (worker disconnected or silent for 30+ minutes)
- **Finished**: *Not yet read*, *Recently done*
- **Parked**: questions older than 3 days, hidden until you press Show

Each row links to the session and shows its latest ask or summary. Sessions started by another session are marked ↳. It refreshes every minute, shows a toast when a session starts needing you, and puts a count in the status line. `/sessions` reopens the pane.

Needs the `claude-code-remote` MCP server (present in Claude Code cloud sessions). Thresholds are `PARK_AFTER_H` and `STALL_AFTER_MIN` at the top of `hooks/register.tsx`.
