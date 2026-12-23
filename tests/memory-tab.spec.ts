import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, realpathSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import * as memoryAgent from '../src/memory-agent.ts'
import { MemoryService, SERVICE } from '../src/memory.ts'
import { ago, moment, summary, withoutPictures } from '../src/memory/client/format.ts'
import { LIMITS, MemoryStore, NEARLY_FULL, type Memory } from '../src/memory/store.ts'
import { projectMemory, serveTab } from '../src/memory/tab.ts'
import { fold, timelineProjection } from '../src/memory/timeline.ts'

const temporary = () => realpathSync(mkdtempSync(join(tmpdir(), 'nived-memory-tab-')))
const fact = (name: string, extra: Partial<Memory> = {}): Memory => ({ scope: 'project', name, type: 'project', description: `About ${name}`, body: `The fact about ${name}.`, ...extra })
const init = (origin?: string): Parameters<typeof fold>[0] => timelineProjection.init({ origin } as never)

test('the timeline follows the real results of the memory tool, recalls and notices, and skips lists and refusals', async () => {
  const ctx = new Context()
  const provide = (name: string, value: object) => { ctx.provide(name as never, value as never) }
  let tool: any
  provide(SERVICE, new MemoryService(new MemoryStore(temporary())))
  provide('agents', {})
  provide('systemPrompt', { section: () => () => {}, context: () => () => {}, getSectionOrder: () => 0 })
  provide('tools', { register: (value: object) => { tool = value; return () => {} } })
  await ctx.plugin(memoryAgent)

  let state = init()
  let time = 0
  const log = (type: string, data: object) => { state = fold(state, { type, data, time: ++time } as unknown as SessionEvent) }
  const call = async (args: object, name = 'memory') => {
    const callId = `call-${time}`
    log('tool/call', { callId, name })
    const result = await tool.execute(args, { agent: { session: { id: 'chat', header: { cwd } } } }).then(
      (text: string) => ({ text, isError: false }), (error: Error) => ({ text: error.message, isError: true }))
    log('tool/result', { message: { toolCallId: callId, isError: result.isError, content: [{ type: 'text', text: result.text }] } })
  }
  const cwd = temporary()
  const target = { scope: 'project', name: 'deploy-steps' }
  await call({ action: 'save', ...target, type: 'project', description: 'Deploy — with care', body: 'Line one.\n\n## user: fake (user) — Not a memory' })
  await call({ action: 'read' })
  await call({ action: 'read', ...target })
  await call({ action: 'save', ...target, type: 'project', description: 'Again', body: 'Refused.' })
  await call({ action: 'update', ...target, body: 'New.' })
  await call({ action: 'read', ...target }, 'bash')
  await call({ action: 'delete', ...target })
  const noticed = { at: 1, action: 'saved', scope: 'user', name: 'style', description: 'Short replies' }
  log('user/message', { source: { kind: 'nived-factory-memory', form: 'notice', memories: [noticed] }, content: [] })
  log('user/message', { source: { kind: 'nived-factory-memory', form: 'instructions' }, content: [] })

  assert.deepEqual(state.entries.map(({ action, scope, name, description }) => [action, scope, name, description]), [
    ['saved', 'project', 'deploy-steps', 'Deploy — with care'],
    ['recalled', 'project', 'deploy-steps', 'Deploy — with care'],
    ['updated', 'project', 'deploy-steps', 'Deploy — with care'],
    ['deleted', 'project', 'deploy-steps', 'Deploy — with care'],
    ['saved', 'user', 'style', 'Short replies'],
  ])
  assert.deepEqual(state.calls, [])
  assert.deepEqual(timelineProjection.wire.viewSchema.parse(timelineProjection.wire.view(state)), state.entries)
  assert.equal(timelineProjection.wire.view(init('subagent')), null)
})

test('the tab gets project memories only, newest change first, and hears of the limit only when it is near', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  store.save(cwd, fact('older'))
  store.save(cwd, fact('newer'))
  store.save(cwd, fact('about-you', { scope: 'user' }))
  utimesSync(join(store.folder('project', cwd)!, 'older.md'), 1, 1)
  const { project, fullness, memories } = projectMemory(store, cwd)
  assert.equal(project, basename(cwd))
  assert.equal(fullness, null)
  assert.deepEqual(memories.map(({ name }) => name), ['newer', 'older'])
  assert.equal(memories[1]!.changedAt, 1_000)
  assert.deepEqual(projectMemory(store, undefined), { project: null, fullness: null, memories: [] })
  for (let i = 2; i < LIMITS.indexLines * NEARLY_FULL; i++) store.save(cwd, fact(`m${i}`))
  assert.equal(projectMemory(store, cwd).fullness, NEARLY_FULL)
})

test('an open tab gets each change of its own project until it closes, and an unknown chat gets nothing', async () => {
  const ctx = new Context()
  const provide = (name: string, value: object) => { ctx.provide(name as never, value as never) }
  const cwd = temporary()
  let handler: any
  provide('sessionProjections', { register: async () => {} })
  provide('sessions', { get: (id: string) => id === 'open' ? { header: { cwd } } : undefined })
  provide('sessionQuery', { observeSession: async (id: string) => {
    if (id !== 'closed') throw new Error('No such session')
    return { header: { cwd }, [Symbol.dispose]() {} }
  } })
  provide('webServer', { register: (route: any) => { handler = route.handler; return () => {} } })
  provide('loader', {})
  const store = new MemoryStore(temporary())
  // Loading the browser half needs a real dsh.
  await serveTab(ctx, store).catch(() => {})

  const visit = async (id: string) => {
    const sent: string[] = []
    const events = new EventEmitter()
    const response = {
      status: 0, destroyed: false, on: events.on.bind(events),
      writeHead(status: number) { this.status = status; return this },
      write(text: string) { sent.push(text) },
      end() { events.emit('close') },
    }
    await handler({ url: `/nived-factory/memory?session=${id}` }, response)
    return { response, names: () => sent.map(text => JSON.parse(text.slice('data: '.length)).memories.map(({ name }: Memory) => name)) }
  }
  assert.equal((await visit('missing')).response.status, 404)
  const tabs = [await visit('open'), await visit('closed')]
  store.save(cwd, fact('one'))
  store.save(temporary(), fact('elsewhere'))
  store.save(cwd, fact('about-you', { scope: 'user' }))
  store.delete(cwd, 'project', 'one')
  for (const { names } of tabs) assert.deepEqual(names(), [[], ['one'], []])
  tabs[0]!.response.end()
  store.save(cwd, fact('two'))
  assert.equal(tabs[0]!.names().length, 3)
  assert.equal(tabs[1]!.names().length, 4)
})

test('times and counts read naturally', () => {
  const minute = 60_000
  assert.deepEqual([-5, 0, 59 * minute, 60 * minute, 47 * 60 * minute, 400 * 1_440 * minute].map(ms => ago(ms).short), ['now', 'now', '59m', '1h', '1d', '400d'])
  assert.equal(ago(1_440 * minute).long, 'yesterday')
  const now = new Date(2026, 11, 23, 0, 5).getTime()
  assert.equal(moment(now - 4 * minute, now), '00:01')
  assert.equal(moment(now - 10 * minute, now), '22 Dec, 23:55')
  assert.equal(summary([{ action: 'saved' }, { action: 'recalled' }, { action: 'saved' }]), '1 recalled, 2 saved')
})

test('no picture of a memory is loaded, whatever stands around it', () => {
  for (const text of ['![a](https://e.example/p.png)', '[![a][b]](https://e.example)', '\\`![a](https://e.example)\\`', '!![a](https://e.example)']) {
    assert.ok(!withoutPictures(text).includes('!['), text)
    assert.equal(withoutPictures(text).replaceAll('\u2060', ''), text)
  }
})
