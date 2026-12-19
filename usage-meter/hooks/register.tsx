import type { EngineInterface, Register } from 'claude-code'

const WARN_AT = [80, 95]

const label = (kind: string): string =>
  kind === 'five_hour' ? '5h' : kind === 'seven_day' ? '7d' : kind.replace(/_/g, ' ')

// Thresholds already warned about, so each warning shows once per crossing.
const warned = new Set<string>()

async function show($: EngineInterface) {
  const usage = await $.session.usage()
  const parts: string[] = []
  const context = usage.context.percent
  if (context !== undefined) parts.push(`ctx ${Math.round(context)}%`)
  for (const limit of usage.rateLimits) {
    parts.push(`${label(limit.kind)} ${Math.round(limit.percentUsed)}%`)
  }
  if (usage.cost) parts.push(`$${usage.cost.usd.toFixed(2)}`)
  $.ui.status(parts.length > 0 ? parts.join(' · ') : undefined)

  const levels: [string, number | undefined][] = [
    ['Context', context],
    ...usage.rateLimits.map(l => [`${label(l.kind)} limit`, l.percentUsed] as [string, number]),
  ]
  for (const [name, value] of levels) {
    if (value === undefined) continue
    for (const at of WARN_AT) {
      const id = `${name}:${at}`
      if (value >= at && !warned.has(id)) {
        warned.add(id)
        const tip = name === 'Context' ? ' — consider /compact' : ''
        $.ui.toast(`${name} at ${Math.round(value)}%${tip}`)
      } else if (value < at - 10) {
        warned.delete(id)
      }
    }
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const ran = await next(e)
    void show($)

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const ran = await next(e)
    if (!e.agentId) void show($)

    return ran
  })
}
