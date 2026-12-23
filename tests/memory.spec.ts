import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type MessageSourceMap } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import * as memory from '../src/memory.ts'
import * as memoryAgent from '../src/memory-agent.ts'
import { operations, problemsSection, transcript, worthReviewing } from '../src/memory/reviewer.ts'
import { rank } from '../src/memory/search.ts'
import { findSecret } from '../src/memory/secrets.ts'
import { LIMITS, MemoryError, MemoryStore, NEARLY_FULL, parse, projectKey, type Memory } from '../src/memory/store.ts'

const temporary = () => realpathSync(mkdtempSync(join(tmpdir(), 'nived-memory-')))
const fact = (name: string, extra: Partial<Memory> = {}): Memory => ({ scope: 'project', name, type: 'project', description: `About ${name}`, body: `The fact about ${name}.`, ...extra })

test('a saved memory is a file with frontmatter, and the index follows every change', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  store.save(cwd, fact('deploy-steps', { description: 'How "deploy" works: run the script' }))
  store.save(cwd, fact('alpha'))
  const folder = store.folder('project', cwd)!
  const file = readFileSync(join(folder, 'deploy-steps.md'), 'utf8')
  assert.match(file, /^---\nname: deploy-steps\ndescription: "How \\"deploy\\" works: run the script"\nmetadata:\n {2}type: project\n---\n\nThe fact/)
  assert.deepEqual(parse('project', file)?.description, 'How "deploy" works: run the script')
  assert.equal(readFileSync(join(folder, 'MEMORY.md'), 'utf8'), '- [alpha](alpha.md) (project) — About alpha\n- [deploy-steps](deploy-steps.md) (project) — How "deploy" works: run the script\n')

  store.update(cwd, 'project', 'alpha', { body: 'New body.' })
  assert.equal(store.get('project', cwd, 'alpha')?.body, 'New body.')
  assert.equal(store.get('project', cwd, 'alpha')?.description, 'About alpha', 'an update keeps what it does not change')
  store.delete(cwd, 'project', 'alpha')
  assert.deepEqual(store.list('project', cwd).map(({ name }) => name), ['deploy-steps'])
  assert.doesNotMatch(readFileSync(join(folder, 'MEMORY.md'), 'utf8'), /alpha/)
  assert.deepEqual(store.list('user', cwd), [], 'scopes are separate')
})

test('the store refuses duplicates, bad fields, oversized memories and a full index', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  store.save(cwd, fact('one'))
  const refused = (change: () => unknown, pattern: RegExp) => assert.throws(change, (error: Error) => error instanceof MemoryError && pattern.test(error.message))
  refused(() => store.save(cwd, fact('one')), /exists. Read it and update it/)
  refused(() => store.save(cwd, fact('two', { description: 'about ONE' })), /same description/)
  refused(() => store.save(cwd, fact('Bad Name')), /lowercase words/)
  refused(() => store.save(cwd, fact('three', { type: 'nonsense' as never })), /type must be/)
  refused(() => store.save(cwd, fact('four', { description: 'x'.repeat(201) })), /at most 200/)
  refused(() => store.save(cwd, fact('five', { body: ' ' })), /body must not be empty/)
  refused(() => store.save(cwd, fact('six', { body: 'word '.repeat(900) })), /more than the 4096/)
  refused(() => store.update(cwd, 'project', 'missing', { body: 'x' }), /no project memory named "missing"/)
  refused(() => store.delete(cwd, 'user', 'one'), /no user memory/)
  refused(() => store.save(undefined, fact('seven')), /no project folder/)

  const full = new MemoryStore(temporary())
  for (let i = 0; i < LIMITS.indexLines; i++) full.save(cwd, fact(`m${i}`))
  assert.equal(full.fullness('project', cwd), 1)
  refused(() => full.save(cwd, fact('one-more')), /memory is full/)
})

test('secrets are refused, not stored', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  for (const body of [
    'The key is sk-proj-abcdefghijklmnopqrstuvwxyz123456',
    'OPENROUTER_API_KEY=or-12345678abcdefgh',
    'password: hunter2hunter2',
    'Use ghp_abcdefghijklmnopqrstuvwxyz0123456789',
    'AKIAIOSFODNN7EXAMPLE is the deploy key',
    '-----BEGIN OPENSSH PRIVATE KEY-----',
    'Connect to postgres://admin:s3cretpass@db.example.com/app',
    'token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
  ]) {
    assert.ok(findSecret(body), body)
    assert.throws(() => store.save(cwd, fact('secret', { body })), /looks like it holds/)
  }
  for (const body of [
    'The API key lives in ~/.dsh/.credentials.yaml; never print it.',
    'Set OPENROUTER_API_KEY=<your key> before running.',
    'Pass the token as $GITHUB_TOKEN.',
    'The password reset flow sends an email.',
    'Run `pnpm test` before every merge.',
  ]) assert.equal(findSecret(body), undefined, body)
  assert.deepEqual(store.list('project', cwd), [])
})

test('worktrees of one repository share one project memory, other folders get their own', () => {
  const repo = temporary()
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' })
  git('init', '-q', '-b', 'main')
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'start')
  const worktree = join(temporary(), 'tree')
  git('worktree', 'add', '-q', worktree)
  const store = new MemoryStore(temporary())
  assert.equal(store.folder('project', worktree), store.folder('project', repo))
  assert.equal(store.folder('project', join(repo, '.git', '..')), store.folder('project', repo))
  assert.notEqual(store.folder('project', temporary()), store.folder('project', repo))
  assert.equal(projectKey('/home/a b/c:d'), '--home-a~0020b-c-d--')
})

test('hand-made files that are not memories are left alone', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  store.save(cwd, fact('real'))
  const folder = store.folder('project', cwd)!
  writeFileSync(join(folder, 'notes.md'), 'just notes')
  writeFileSync(join(folder, 'renamed.md'), readFileSync(join(folder, 'real.md')))
  assert.deepEqual(store.list('project', cwd).map(({ name }) => name), ['real'])
})

test('search ranks by shared words and ignores unrelated memories', () => {
  const docs = ['deploy uses a blue green switch on the staging server', 'Veda is she, dry humour', 'deploy deploy deploy']
  const ranked = rank('how do we deploy to staging?', docs, doc => doc)
  assert.deepEqual(ranked.map(({ document }) => document), [docs[0], docs[2]])
  assert.deepEqual(rank('the', docs, doc => doc), [])
})

const text = (value: string) => [{ type: 'text', text: value }]
let seq = 0
const ev = (type: string, data: object) => ({ type, seq: ++seq, data }) as unknown as SessionEvent
const userEvent = (value: string, kind = 'user') => ev('user/message', { source: { kind }, content: text(value) })
const agentEvent = (value: string) => ev('assistant/message', { message: { content: text(value) } })

test('the reviewer reads what the user said, replies, subagent reports and failures, never successful tool output', () => {
  const before = userEvent('old message')
  const events = [
    before,
    userEvent('Use pnpm, never npm'),
    userEvent('skill text', 'skill-invocation'),
    ev('tool/call', { callId: 'a', name: 'bash' }),
    ev('tool/result', { message: { toolCallId: 'a', content: text('all files listed'), isError: false } }),
    ev('tool/call', { callId: 'b', name: 'bash' }),
    ev('tool/result', { message: { toolCallId: 'b', content: text(`EACCES ${'x'.repeat(2_000)}`), isError: true } }),
    userEvent(`${'r'.repeat(5_000)}Problems I hit: the port was taken`, 'subagent-settled'),
    agentEvent('Done.'),
  ]
  const items = transcript(events, before.seq)
  assert.deepEqual(items.map(({ role }) => role), ['user', 'error', 'subagent', 'agent'])
  assert.equal(items[1]!.text.slice(0, 13), 'bash: EACCES ')
  assert.ok(items[1]!.text.length <= 1_006)
  assert.ok(items[2]!.text.endsWith('the port was taken') && items[2]!.text.length <= 4_001)
  assert.equal(worthReviewing([{ role: 'agent', text: 'hi' }]), false)
  assert.equal(worthReviewing(items), true)

  const many = Array.from({ length: 40 }, (_, i) => userEvent(`${i} ${'w'.repeat(1_990)}`))
  const kept = transcript(many, 0)
  assert.ok(kept.reduce((sum, { text: value }) => sum + value.length, 0) <= 30_000)
  assert.match(kept.at(-1)!.text, /^39 /, 'the latest items are kept')
})

test('only well-formed save and update operations come out of the answer, at most three', () => {
  const answer = `Thinking...\n{"operations": [
    {"why": "DECISION", "action": "save", "scope": "project", "name": "a", "type": "project", "description": "d", "body": "b"},
    {"action": "delete", "scope": "project", "name": "a"},
    {"action": "update", "scope": "team", "name": "a", "body": "b"},
    {"action": "update", "scope": "user", "name": "b", "body": "new", "type": "bogus"},
    {"action": "save", "scope": "user", "name": "c"},
    {"action": "save", "scope": "user", "name": "d"}
  ]}`
  assert.deepEqual(operations(answer), [
    { action: 'save', scope: 'project', name: 'a', type: 'project', description: 'd', body: 'b' },
    { action: 'update', scope: 'user', name: 'b', type: undefined, description: undefined, body: 'new' },
  ])
  for (const bad of ['', 'nothing', '{"operations": "x"}', '{not json}']) assert.deepEqual(operations(bad), [])
})

test('the reviewer saves and updates but never deletes, and stops adding to a nearly full scope', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  store.save(cwd, fact('kept'))
  const notices = memory.applyOperations(store, cwd, [
    { action: 'save', scope: 'project', name: 'new-one', type: 'feedback', description: 'Use pnpm', body: 'Use pnpm.' },
    { action: 'update', scope: 'project', name: 'kept', body: 'Changed.' },
    { action: 'save', scope: 'project', name: 'leak', type: 'project', description: 'Key', body: 'sk-abcdefghijklmnopqrstuvwxyz' },
    { action: 'save', scope: 'project', name: 'incomplete', type: 'project' },
  ], store.all(cwd))
  assert.deepEqual(notices.map(({ text: line }) => line), ['Saved to project memory: Use pnpm', 'Updated project memory "kept": About kept'])
  assert.deepEqual(store.list('project', cwd).map(({ name }) => name), ['kept', 'new-one'])

  const nearlyFull = new MemoryStore(temporary())
  for (let i = 0; i < LIMITS.indexLines * NEARLY_FULL; i++) nearlyFull.save(cwd, fact(`m${i}`))
  assert.deepEqual(memory.applyOperations(nearlyFull, cwd, [{ action: 'save', scope: 'project', name: 'extra', type: 'project', description: 'x', body: 'y' }], nearlyFull.all(cwd)), [])
})

test('the reviewer never undoes a change made while it was thinking, nor updates a memory it did not see', () => {
  const store = new MemoryStore(temporary())
  const cwd = temporary()
  store.save(cwd, fact('deploy-target', { body: 'Deploys go to Fly.io.' }))
  const seen = store.all(cwd)
  store.update(cwd, 'project', 'deploy-target', { body: 'Deploys go to Render.' })
  store.save(cwd, fact('newer'))
  const notices = memory.applyOperations(store, cwd, [
    { action: 'update', scope: 'project', name: 'deploy-target', body: 'Deploys go to Fly.io, with fly deploy.' },
    { action: 'update', scope: 'project', name: 'newer', body: 'Changed.' },
  ], seen)
  assert.deepEqual(notices, [])
  assert.equal(store.get('project', cwd, 'deploy-target')?.body, 'Deploys go to Render.')
  assert.equal(store.get('project', cwd, 'newer')?.body, 'The fact about newer.')
})

/** The memory row of the Factory preset, with the Memory component's service, in a chat at `cwd`. */
async function agentRow({ cwd = temporary(), depth = 0, on = true } = {}) {
  const ctx = new Context()
  const provide = (name: string, value: object) => { ctx.provide(name as never, value as never) }
  const service = new memory.MemoryService(new MemoryStore(temporary()))
  if (on) provide(memory.SERVICE, service)
  const sections: any[] = []
  const contexts: any[] = []
  let tool: any
  provide('agents', {})
  provide('systemPrompt', { section: (s: object) => { sections.push(s); return () => {} }, context: (c: object) => { contexts.push(c); return () => {} }, getSectionOrder: () => 0 })
  provide('tools', { register: (t: object) => { tool = t; return () => {} } })
  await ctx.plugin(memoryAgent)
  const session = { id: 'chat', header: { cwd, delegationDepth: depth } }
  const call = (args: object) => tool.execute(args, { agent: { session } })
  const step = async (messages: unknown[]) => await ctx.waterfall('agent/pre-step' as never, { agent: { session }, messages } as never, (async () => ({ kind: 'enter', messages })) as never) as unknown as PreStepDecision
  return { service, cwd, session, sections, contexts, call, step }
}

const userMessage = (value: string, kind = 'user') => createUserMessage({ content: text(value) as never, source: { kind } as MessageSourceMap['user'] })

test('the memory tool saves, reads, updates and deletes for the main agent', async () => {
  const { call, contexts, session } = await agentRow()
  assert.match(await call({ action: 'save', scope: 'user', name: 'reply-style', type: 'user', description: 'Likes short replies', body: 'Short replies.' }), /Saved to user memory: reply-style/)
  assert.match(await call({ action: 'read' }), /user memory:\n- \[reply-style\]/)
  assert.match(await call({ action: 'read', scope: 'user', name: 'reply-style' }), /Short replies\./)
  assert.match(contexts[0].text({ session }), /<memory-index>\nProject memory:\n\(empty\)\n\nUser memory:\n- \[reply-style\]/)
  assert.match(await call({ action: 'update', scope: 'user', name: 'reply-style', body: 'Very short.' }), /Updated/)
  await assert.rejects(call({ action: 'save', scope: 'user', name: 'x' }), /type is needed to save/)
  await assert.rejects(call({ action: 'update', scope: 'user', name: 'x' }), /needs type, description or body/)
  await assert.rejects(call({ action: 'save', scope: 'user', name: 'reply-style', type: 'user', description: 'd', body: 'b' }), /exists/)
  assert.match(await call({ action: 'delete', scope: 'user', name: 'reply-style' }), /Deleted/)
  await assert.rejects(call({ action: 'read', scope: 'user', name: 'reply-style' }), /no user memory/)
})

test('subagents read memory, never change it, and are told to report the problems they hit', async () => {
  const { call, sections, session } = await agentRow({ depth: 1 })
  await assert.rejects(call({ action: 'save', scope: 'project', name: 'a', type: 'project', description: 'd', body: 'b' }), /Subagents can only read/)
  assert.match(await call({ action: 'read' }), /project memory:\n\(empty\)/)
  assert.match(sections[0].text({ session }), /Problems I hit/)
  assert.doesNotMatch(sections[0].text({ session: { header: {} } }), /Problems I hit/)
})

test('with Memory switched off, the row adds nothing and the tool says so', async () => {
  const { call, sections, contexts, session, step } = await agentRow({ on: false })
  assert.equal(sections[0].text({ session }), '')
  assert.equal(contexts[0].text({ session }), '')
  await assert.rejects(call({ action: 'read' }), /switched off/)
  const decision = await step([userMessage('deploy please')])
  assert.ok(decision.kind !== 'reject' && decision.messages.length === 1)
})

test('a user message recalls the closest memories once, and queued notices appear at the next step', async () => {
  const { service, cwd, step } = await agentRow()
  service.store.save(cwd, fact('deploy-steps', { description: 'How to deploy to staging', body: 'Run the staging deploy script.' }))
  service.store.save(cwd, fact('persona', { description: 'Veda voice', body: 'Dry humour.' }))
  const entry = { at: 5, action: 'saved' as const, scope: 'project' as const, name: 'use-pnpm', description: 'Use pnpm' }
  service.notify('chat', { text: 'Saved to project memory: Use pnpm', entry })

  const first = await step([userMessage('please deploy to staging')])
  assert.ok(first.kind !== 'reject')
  const [, notice, recall] = first.messages
  assert.deepEqual(notice?.source, { kind: 'nived-factory-memory', form: 'notice', summary: 'Saved to project memory: Use pnpm', memories: [entry] })
  assert.match(JSON.stringify(recall?.content), /deploy-steps/)
  const { memories } = recall!.source as { memories: { action: string, name: string }[] }
  assert.deepEqual(memories.map(({ action, name }) => [action, name]), [['recalled', 'deploy-steps']])
  assert.doesNotMatch(JSON.stringify(recall?.content), /persona/)

  const again = await step([userMessage('deploy to staging again')])
  assert.ok(again.kind !== 'reject' && again.messages.length === 1, 'neither the notice nor the memory repeats')
  const other = await step([userMessage('a report', 'subagent-settled')])
  assert.ok(other.kind !== 'reject' && other.messages.length === 1, 'only the user\'s own words trigger recall')
})

/** The Memory component in a dsh whose model answers with `answer`, and one chat it can emit events for. */
async function component(answer: (input: any) => Promise<string>, { preset = 'factory', origin = 'user' } = {}) {
  const sessions: Record<string, { events: SessionEvent[], session: object }> = {}
  const home = temporary()
  const cwd = temporary()
  const events: SessionEvent[] = []
  const session = { id: 'chat', header: { origin, cwd }, snapshotEvents: () => events, requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) }
  const inputs: any[] = []
  const ctx = new Context()
  const provide = (name: string, value: unknown) => { ctx.provide(name as never, value as never) }
  provide('agentPresets', { presetForSession: () => preset })
  provide('dshPath', (...segments: string[]) => join(home, ...segments))
  provide('llm', {
    prepareCall: async (config: object, _signal: AbortSignal, configure: any) => ({
      config: configure(config, { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }),
      async* stream(options: any) {
        const input = JSON.parse(options.messages[0].content[0].text)
        inputs.push({ input, options })
        const value = await answer(input)
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text: value }
        yield { type: 'block-end', index: 0, block: { type: 'text', text: value } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }),
  })
  await ctx.plugin(memory)
  const service = ctx.get(memory.SERVICE) as memory.MemoryService
  const emit = (event: SessionEvent) => {
    events.push(event)
    ctx.emit('session/event' as never, session as never, event as never)
  }
  /** Events of a subagent chat started by `parent`. */
  const emitSubagent = (id: string, parent: string, event: SessionEvent) => {
    const chat = sessions[id] ??= { events: [], session: { id, header: { origin: 'subagent', parentSession: parent, cwd }, snapshotEvents: () => sessions[id]!.events } }
    chat.events.push(event)
    ctx.emit('session/event' as never, chat.session as never, event as never)
  }
  return { ctx, service, cwd, inputs, emit, emitSubagent }
}

const save = (name: string) => JSON.stringify({ operations: [{ action: 'save', scope: 'project', name, type: 'feedback', description: `Rule ${name}`, body: 'Body.' }] })

test('after a finished turn the reviewer saves what the turn taught, with a notice, on the lowest thinking level', async () => {
  const { service, cwd, inputs, emit } = await component(async () => save('use-pnpm'))
  emit(ev('turn/start', {}))
  emit(userEvent('Use pnpm, never npm'))
  emit(agentEvent('Got it.'))
  emit(ev('turn/end', { reason: { kind: 'completed' } }))
  await wait(20)
  assert.equal(inputs.length, 1)
  assert.equal(inputs[0].options.reasoningEffort, 'low')
  assert.equal(inputs[0].options.purpose, 'memory-review')
  assert.deepEqual(inputs[0].input.transcript.map(({ role }: any) => role), ['user', 'agent'])
  assert.deepEqual(service.store.list('project', cwd).map(({ name }) => name), ['use-pnpm'])
  const [notice] = service.take('chat')
  assert.equal(notice?.text, 'Saved to project memory: Rule use-pnpm')
  assert.deepEqual({ ...notice.entry, at: 0 }, { at: 0, action: 'saved', scope: 'project', name: 'use-pnpm', description: 'Rule use-pnpm' })

  // The next review starts where the last one ended.
  emit(ev('turn/start', {}))
  emit(userEvent('Thanks'))
  emit(ev('turn/end', { reason: { kind: 'completed' } }))
  await wait(20)
  assert.deepEqual(inputs[1].input.transcript.map(({ text: value }: any) => value), ['Thanks'])
  assert.match(inputs[1].input.memories[0], /use-pnpm/)
})

test('the reviewer skips stopped turns, chats outside Factory, subagent chats and turns with only the agent talking', async () => {
  for (const options of [{ preset: 'standard' }, { origin: 'subagent' }]) {
    const { inputs, emit } = await component(async () => save('x'), options)
    emit(ev('turn/start', {}))
    emit(userEvent('Use pnpm'))
    emit(ev('turn/end', { reason: { kind: 'completed' } }))
    await wait(20)
    assert.equal(inputs.length, 0, JSON.stringify(options))
  }
  const { inputs, emit } = await component(async () => save('x'))
  emit(ev('turn/start', {}))
  emit(userEvent('Use pnpm'))
  emit(ev('turn/end', { reason: { kind: 'aborted' } }))
  await wait(20)
  assert.equal(inputs.length, 0)
  emit(ev('turn/start', {}))
  emit(agentEvent('I continued on my own.'))
  emit(ev('turn/end', { reason: { kind: 'completed' } }))
  await wait(20)
  assert.equal(inputs.length, 1, 'the stopped turn\'s words go into the next review')
  assert.deepEqual(inputs[0].input.transcript.map(({ role }: any) => role), ['user', 'agent'])
})

test('a long turn is reviewed every 25 steps and when compaction starts, one review at a time', async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  const { inputs, emit } = await component(async () => {
    await gate
    return '{"operations": []}'
  })
  emit(ev('turn/start', {}))
  emit(userEvent('Build the whole spec'))
  for (let i = 0; i < memory.STEPS_PER_REVIEW - 1; i++) emit(ev('step/end', {}))
  await wait(10)
  assert.equal(inputs.length, 0)
  emit(ev('step/end', {}))
  await wait(10)
  assert.equal(inputs.length, 1)
  emit(ev('tool/call', { callId: 'c', name: 'bash' }))
  emit(ev('tool/result', { message: { toolCallId: 'c', content: text('port in use'), isError: true } }))
  emit(ev('compaction/start', {}))
  emit(ev('compaction/start', {}))
  await wait(10)
  assert.equal(inputs.length, 1, 'no second review while one runs')
  release()
  await wait(20)
  assert.equal(inputs.length, 2, 'the waiting triggers run as one review afterwards')
  assert.deepEqual(inputs[1].input.transcript.map(({ role }: any) => role), ['error'])
})

test('a subagent that closes without "Problems I hit" is asked once to add it', async () => {
  const ctx = new Context()
  const provide = (name: string, value: object) => { ctx.provide(name as never, value as never) }
  provide(memory.SERVICE, new memory.MemoryService(new MemoryStore(temporary())))
  provide('agents', {})
  provide('systemPrompt', { section: () => () => {}, context: () => () => {}, getSectionOrder: () => 0 })
  provide('tools', { register: () => () => {} })
  await ctx.plugin(memoryAgent)
  const agentOf = (depth: number, reply: string) => {
    const steered: string[] = []
    const agent = {
      steered,
      session: { header: { delegationDepth: depth }, snapshotEvents: () => [agentEvent(reply)] },
      steer: (message: { content: { text: string }[] }) => { steered.push(message.content[0]!.text) },
    }
    return agent
  }
  const stop = async (agent: object, turn: number) => { await ctx.serial('agent/turn-stopping' as never, { agent, turn } as never) }

  const forgetful = agentOf(1, 'Done: the tests pass.')
  await stop(forgetful, 1)
  await stop(forgetful, 1)
  assert.equal(forgetful.steered.length, 1, 'once per turn, so a stubborn model cannot loop')
  assert.match(forgetful.steered[0]!, /Problems I hit/)
  for (const agent of [agentOf(1, 'Done.\n\n## Problems I hit\nNone'), agentOf(0, 'Done.')]) {
    await stop(agent, 1)
    assert.equal(agent.steered.length, 0)
  }
})

test('the "Problems I hit" section is read from the subagent\'s own reply, also when it is nested', () => {
  assert.equal(problemsSection('Done.\n\n**Problems I hit:** vitest hung; use --run.'), 'vitest hung; use --run.')
  assert.equal(problemsSection('Done.\n\n## Problems I hit\n- port taken\n- fixed with PORT=3100'), '- port taken\n- fixed with PORT=3100')
  for (const reply of ['Done.', 'Done.\n\nProblems I hit: None', 'Done.\n\n**Problems I hit:**\n**None.**', 'Problems I hit:']) assert.equal(problemsSection(reply), undefined, reply)
})

test('a subagent\'s problems reach the main chat\'s next review, even when its closing reply never reached the main chat', async () => {
  const { inputs, emit, emitSubagent } = await component(async () => '{"operations": []}')
  emit(ev('turn/start', {}))
  emit(userEvent('Build ticket 12 with a subagent'))
  emitSubagent('child', 'chat', ev('turn/start', {}))
  emitSubagent('grandchild', 'child', ev('turn/start', {}))
  emitSubagent('grandchild', 'child', agentEvent('Done.\n\nProblems I hit:\n- vitest hung in watch mode; ran it with --run.'))
  emitSubagent('grandchild', 'child', ev('turn/end', { reason: { kind: 'completed' } }))
  emitSubagent('child', 'chat', agentEvent('Done.\n\nProblems I hit: None'))
  emitSubagent('child', 'chat', ev('turn/end', { reason: { kind: 'completed' } }))
  await wait(10)
  assert.equal(inputs.length, 0, 'subagent chats are not reviewed themselves')
  emit(ev('turn/end', { reason: { kind: 'completed' } }))
  await wait(20)
  assert.deepEqual(inputs[0].input.transcript.map(({ role }: any) => role), ['subagent', 'user'])
  assert.match(inputs[0].input.transcript[0].text, /vitest hung/)
  emit(ev('turn/start', {}))
  emit(userEvent('Next'))
  emit(ev('turn/end', { reason: { kind: 'completed' } }))
  await wait(20)
  assert.deepEqual(inputs[1].input.transcript.map(({ role }: any) => role), ['user'], 'a report is reviewed once')
})
