import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Board, BoardSession, Status } from '../types'

const PANE = 'session-board'
const SERVER = 'claude-code-remote'
const POLL_MS = 60_000
/** A question older than this moves from "answer" to "parked". */
const PARK_AFTER_H = 72
/** A working session silent this long counts as stalled. */
const STALL_AFTER_MIN = 30

// Change the tag when BoardSession's fields change: it declines what an
// earlier version stored, which outlives a reload.
const board = atom({ plugin: 'session-board', key: 'board' } as const, null, {
  shape: 'board-2',
})
const isLoading = atom({ plugin: 'session-board', key: 'isLoading' } as const, false)
const isParkedOpen = atom(
  { plugin: 'session-board', key: 'isParkedOpen' } as const,
  false,
)

const NEEDS_YOU: Status[] = ['answer', 'merge', 'failed']

const SECTIONS: { title: string; groups: { status: Status; title: string; max: number }[] }[] = [
  {
    title: 'Needs your attention',
    groups: [
      { status: 'answer', title: 'Waiting on your answer', max: 20 },
      { status: 'merge', title: 'Waiting for you to merge', max: 20 },
      { status: 'failed', title: 'Failed', max: 10 },
    ],
  },
  {
    title: 'In progress',
    groups: [
      { status: 'working', title: 'Working', max: 20 },
      { status: 'stalled', title: 'Stalled', max: 10 },
    ],
  },
  {
    title: 'Finished',
    groups: [
      { status: 'unread', title: 'Not yet read', max: 8 },
      { status: 'done', title: 'Recently done', max: 5 },
    ],
  },
]

type Raw = Record<string, unknown>

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

const hoursSince = (iso: string, now: number): number =>
  (now - Date.parse(iso)) / 3_600_000

/** Where a session stands from your side, from its list_sessions row. */
export const statusOf = (row: Raw, now: number): Status => {
  const hours = hoursSince(text(row.updated_at), now)
  switch (text(row.status_bucket)) {
    case 'SESSION_STATUS_BUCKET_BLOCKED':
      return hours > PARK_AFTER_H ? 'parked' : 'answer'
    case 'SESSION_STATUS_BUCKET_REVIEW_READY':
      return 'merge'
    case 'SESSION_STATUS_BUCKET_FAILED':
      return 'failed'
    case 'SESSION_STATUS_BUCKET_WORKING':
      return row.connection_status === 'disconnected' || hours * 60 > STALL_AFTER_MIN
        ? 'stalled'
        : 'working'
    default:
      return row.unread === true ? 'unread' : 'done'
  }
}

/** Reads the sessions out of list_sessions' answer, whatever wraps the JSON. */
export const parseSessions = (body: string, now: number): BoardSession[] => {
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end < start) return []
  const json = JSON.parse(body.slice(start, end + 1)) as Raw
  const outer = (json.ccr ?? json) as Raw
  const rows = Array.isArray(outer.data) ? (outer.data as Raw[]) : []

  return rows
    .filter(row => row.session_status !== 'SESSION_STATUS_ARCHIVED')
    .map(row => {
      const turn = (row.post_turn_summary ?? {}) as Raw
      const status = statusOf(row, now)

      return {
        id: text(row.id),
        title: text(row.title) || 'Untitled session',
        status,
        summary:
          text(turn.needs_action) ||
          text(row.task_summary) ||
          text(turn.recent_action) ||
          (status === 'merge' ? 'PR ready: review and merge' : ''),
        updatedAt: text(row.updated_at),
        isChild: typeof row.parent_session_id === 'string',
      }
    })
}

const age = (iso: string, now: number): string => {
  const ms = now - Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  const min = Math.max(0, Math.round(ms / 60_000))
  if (min < 60) return `${min}m`
  if (min < 60 * 48) return `${Math.round(min / 60)}h`

  return `${Math.round(min / 1440)}d`
}

// Last status seen per session, to notice when one starts needing you.
// A reload starts it over, so the first fetch after one only records.
let seen: Map<string, Status> | null = null

async function refresh($: EngineInterface) {
  await update($, isLoading, () => true)
  let next: Board
  try {
    const result = await $.mcp.call(SERVER, 'list_sessions', { mine: true, limit: 60 })
    const body = result.content
      .map(block => (block.type === 'text' ? block.text : ''))
      .join('\n')
    if (result.isError) throw new Error(body.slice(0, 200) || 'error')
    const now = await $.clock.now()
    const sessions = parseSessions(body, now)
    next = { sessions, fetchedAt: now, error: null }

    if (seen) {
      for (const s of sessions) {
        const was = seen.get(s.id)
        if (!NEEDS_YOU.includes(s.status) || was === undefined || was === s.status) continue
        const what =
          s.status === 'answer'
            ? 'is waiting on your answer'
            : s.status === 'merge'
              ? 'has a PR ready to merge'
              : 'failed'
        $.ui.toast(`"${s.title}" ${what}`)
      }
    }
    seen = new Map(sessions.map(s => [s.id, s.status]))

    const count = sessions.filter(s => NEEDS_YOU.includes(s.status)).length
    $.ui.status(count > 0 ? `${count} session${count === 1 ? '' : 's'} need you` : undefined)
  } catch (err) {
    const old = await read($, board)
    next = {
      sessions: old?.sessions ?? [],
      fetchedAt: old?.fetchedAt ?? 0,
      error: err instanceof Error ? err.message : String(err),
    }
  }
  await update($, board, () => next)
  await update($, isLoading, () => false)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'sessions',
      description: 'Show your Claude Code sessions and which need you',
    })
    void $.ui.open({ id: PANE, title: 'Sessions' })
    void refresh($)
    $.clock.every(POLL_MS, () => void refresh($))

    return next(e)
  })

  on('command.run', { command: 'sessions' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Sessions' })
    void refresh($)

    return { text: 'Sessions pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Link } = $.ui.resolve(e)
    const data = await read($, board)
    const loading = await read($, isLoading)
    const parkedOpen = await read($, isParkedOpen)
    const agents = (await $.agent.list()).filter(
      a => a.status === 'running' || a.status === 'pending' || a.status === 'waiting',
    )
    const self = (await $.env.get('CLAUDE_CODE_REMOTE_SESSION_ID'))?.split('_')[1]
    const now = await $.clock.now()
    const width = e.props.bodyColumns ?? 40
    const sessions = data?.sessions ?? []

    const row = (s: BoardSession) => (
      <Box flexDirection="column" key={s.id}>
        <Box gap="sm">
          <Link href={`https://claude.ai/code/${s.id}`} label={s.title} />
          {self && s.id.endsWith(self) && <Text dimColor>(this one)</Text>}
          <Text dimColor>{age(s.updatedAt, now)}</Text>
        </Box>
        {s.summary !== '' && (
          <Text dimColor wrap="truncate-end">
            {s.isChild ? '↳ ' : ''}
            {s.summary.slice(0, width * 2)}
          </Text>
        )}
      </Box>
    )

    const parked = sessions.filter(s => s.status === 'parked')

    return (
      <Box flexDirection="column" gap="sm">
        <Box gap="sm">
          <Text dimColor>
            {data === null
              ? 'Loading sessions…'
              : `Updated ${age(new Date(data.fetchedAt).toISOString(), now)} ago`}
          </Text>
          <Button
            key="refresh"
            label={loading ? 'Refreshing…' : 'Refresh'}
            onPress={() => refresh($)}
          />
        </Box>
        {data?.error && <Text color="error">Could not load: {data.error}</Text>}
        {agents.length > 0 && (
          <Box flexDirection="column">
            <Text bold>Subagents in this session</Text>
            {agents.map(a => (
              <Text key={a.id} dimColor>
                {a.status} · {a.type} · {a.description}
              </Text>
            ))}
          </Box>
        )}
        {SECTIONS.map(section => {
          const groups = section.groups
            .map(g => ({ ...g, list: sessions.filter(s => s.status === g.status) }))
            .filter(g => g.list.length > 0)
          if (groups.length === 0) return null

          return (
            <Box flexDirection="column" gap="sm" key={section.title}>
              <Text bold color={section.title === 'Needs your attention' ? 'warning' : undefined}>
                {section.title}
              </Text>
              {groups.map(g => (
                <Box flexDirection="column" key={g.status}>
                  <Text dimColor>
                    {g.title} ({g.list.length})
                  </Text>
                  {g.list.slice(0, g.max).map(row)}
                </Box>
              ))}
            </Box>
          )
        })}
        {parked.length > 0 && (
          <Box flexDirection="column">
            <Box gap="sm">
              <Text dimColor>
                Parked: asked you over {PARK_AFTER_H / 24} days ago ({parked.length})
              </Text>
              <Button
                key="parked"
                label={parkedOpen ? 'Hide' : 'Show'}
                onPress={() => update($, isParkedOpen, open => !open)}
              />
            </Box>
            {parkedOpen && parked.slice(0, 30).map(row)}
          </Box>
        )}
        {data !== null && sessions.length === 0 && !data.error && (
          <Text dimColor>No sessions found.</Text>
        )}
      </Box>
    )
  })
}
