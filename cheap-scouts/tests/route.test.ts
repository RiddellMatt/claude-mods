import { expect, test } from 'claude-code/testing'

test('scouts go to haiku; other agents and explicit picks are left alone', async ($, on) => {
  const store = new Map<string, unknown>()
  on('store.get', (_, e) => ({ value: store.get(e.key) }))
  on('store.set', (_, e) => {
    store.set(e.key, e.value)
    return { value: undefined }
  })
  // Stands for the engine: answers with the model it was handed.
  on('agent.spawn', (_, e) => ({ model: e.model ?? 'inherited', agentId: 'a1' }))

  const spawn = (subagentType: string, model?: string) =>
    $.agent.spawn({ prompt: 'p', description: 'd', subagentType, model } as never)

  expect(((await spawn('Explore')) as { model: string }).model).toBe('haiku')
  expect(((await spawn('general-purpose')) as { model: string }).model).toBe('inherited')
  expect(((await spawn('Explore', 'opus')) as { model: string }).model).toBe('opus')

  await $.command.run({ command: 'cheap-scouts', args: '' })
  expect(((await spawn('Explore')) as { model: string }).model).toBe('inherited')
})
