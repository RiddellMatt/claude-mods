import type { Register } from 'claude-code'

// Read-only helpers whose work a small model does well. Anything that edits
// code, plans or reviews keeps the model it would have had.
const SCOUTS = new Set(['Explore', 'web-fetch'])
const MODEL = 'haiku'
const KEY = 'isOn'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'cheap-scouts',
      description: 'Toggle running search and fetch subagents on Haiku',
    })

    return next(e)
  })

  on('command.run', { command: 'cheap-scouts' }, async $ => {
    const isOn = (await $.store.get(KEY)) !== false
    await $.store.set(KEY, !isOn)

    return {
      text: isOn
        ? 'Cheap scouts off: search and fetch subagents use their normal model.'
        : `Cheap scouts on: Explore and web-fetch subagents run on ${MODEL}.`,
    }
  })

  on('agent.spawn', async ($, e, next) => {
    // Respect an explicit choice, and only touch the read-only scouts.
    if (e.model !== undefined || !SCOUTS.has(e.subagentType)) return next(e)
    if ((await $.store.get(KEY)) === false) return next(e)

    $.ui.status(`${e.subagentType} → ${MODEL}`)

    return next({ ...e, model: MODEL })
  })
}
