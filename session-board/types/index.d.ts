/**
 * Where a session stands, from your side:
 * - answer: it asked you something and is waiting (asked within PARK_AFTER_H)
 * - merge: work is done and a PR waits for you to review and merge
 * - failed: its last turn errored
 * - working: running now
 * - stalled: says it is working but its worker dropped or it went quiet
 * - unread: finished and you have not opened it since
 * - done: finished and read
 * - parked: asked you something long ago; kept out of the way
 */
export type Status =
  | 'answer'
  | 'merge'
  | 'failed'
  | 'working'
  | 'stalled'
  | 'unread'
  | 'done'
  | 'parked'

export type BoardSession = {
  id: string
  title: string
  status: Status
  summary: string
  updatedAt: string
  isChild: boolean
}

export type Board = {
  sessions: BoardSession[]
  fetchedAt: number
  error: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'session-board': {
      board: Shaped<Board | null>
      isLoading: boolean
      isParkedOpen: boolean
    }
  }
}
