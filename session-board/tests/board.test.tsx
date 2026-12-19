import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'session-board',
  component: 'Pane',
  requestId: 'session-board',
  props: {
    title: 'Sessions',
    isFocused: false,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const LISTING = JSON.stringify({
  ccr: {
    data: [
      {
        id: 'session_a',
        title: 'Bundle the offline scanner',
        status_bucket: 'SESSION_STATUS_BUCKET_WORKING',
        updated_at: '2026-12-19T08:56:34Z',
        task_summary: 'QA and Android check running',
        parent_session_id: 'session_p',
        unread: true,
      },
      {
        id: 'session_b',
        title: 'Pick a paywall layout',
        status_bucket: 'SESSION_STATUS_BUCKET_BLOCKED',
        updated_at: '2026-12-19T08:50:00Z',
        post_turn_summary: { needs_action: 'Choose option A or B' },
      },
      {
        id: 'session_c',
        title: 'Password reset email',
        status_bucket: 'SESSION_STATUS_BUCKET_REVIEW_READY',
        updated_at: '2026-12-10T02:30:00Z',
      },
      {
        id: 'session_d',
        title: 'Old question',
        status_bucket: 'SESSION_STATUS_BUCKET_BLOCKED',
        updated_at: '2026-12-12T15:00:00Z',
        post_turn_summary: { needs_action: 'Apply the migrations?' },
      },
    ],
  },
})

test('the board groups sessions and shows what each is doing', async ($, on) => {
  on('command.register', () => ({ value: { command: 'sessions' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('mcp.call', () => ({
    value: { content: [{ type: 'text', text: `<wrap>${LISTING}</wrap>` }], isError: false },
  }))
  on('agent.list', () => ({ value: [] }))
  on('clock.every', () => ({ value: { cancel: () => {} } }))
  on('env.get', () => ({ value: 'cse_zzz' }))
  on('clock.now', () => ({ value: Date.parse('2026-12-19T09:00:00Z') }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'sessions', args: '' })

  for (const surface of ['terminal', 'desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /^Waiting on your answer/ }))?.text).toBe('Waiting on your answer (1)')
    expect((await ui.find({ type: 'Text', text: /^Waiting for you to merge/ }))?.text).toBe('Waiting for you to merge (1)')
    expect((await ui.find({ type: 'Text', text: /review and merge/ }))?.text).toContain('PR ready')
    expect((await ui.find({ type: 'Text', text: /^Parked/ }))?.text).toContain('(1)')
    expect(await ui.find({ type: 'Text', text: /Apply the migrations/ })).toBeUndefined()
    expect((await ui.find({ type: 'Text', text: /Choose option A/ }))?.text).toContain('Choose option A or B')
    expect((await ui.find({ type: 'Text', text: /QA and Android/ }))?.text).toContain('↳')
    await ui.unmount()
  }
})
