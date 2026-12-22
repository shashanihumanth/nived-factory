import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { mock, test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { EntryTree } from '@deepseek-ai/cordis-plugin-loader'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import * as suggestions from '../src/prompt-suggestions.ts'

const { excerpt, replyProjection, toSuggestion } = suggestions
const text = (value: string) => [{ type: 'text', text: value }]
const user = (value: string, kind = 'user') => ({ type: 'user/message', data: { source: { kind }, content: text(value) } }) as unknown as SessionEvent
const assistant = (value: string) => ({ type: 'assistant/message', data: { message: { content: text(value) } } }) as unknown as SessionEvent
const end = (seq: number, kind = 'completed') => ({ type: 'turn/end', seq, data: { reason: { kind } } }) as unknown as SessionEvent
const start = { type: 'turn/start', data: {} } as unknown as SessionEvent

test('only a safe answer of one short line becomes a suggestion', () => {
  const read = (answer: string) => toSuggestion(answer, ['implement-spec'])
  assert.equal(read(' NEXT: merge it once CI is green buddy\n'), 'merge it once CI is green buddy')
  assert.equal(read('NEXT: "yes, fix it"'), 'yes, fix it')
  assert.equal(read('NEXT: "yes" to A, "no" to "B"'), '"yes" to A, "no" to "B"')
  assert.equal(read('NEXT: /implement-spec'), '/implement-spec')
  assert.equal(read('NEXT: go \u{1f469}\u200d\u{1f4bb}'), 'go \u{1f469}\u200d\u{1f4bb}')
  for (const answer of ['', 'DONE:', 'RISKY: yes, delete them', 'NEXT:', 'yes, fix it', 'NEXT: a\nb', 'NEXT: /deploy-now', `NEXT: ${'w '.repeat(90)}`, 'NEXT: a\u001b[31m', 'NEXT: \u202eti eteled', 'NEXT: go\u200b']) {
    assert.equal(read(answer), null, JSON.stringify(answer))
  }
})

test('the model gets the user\'s own latest words and the end of the latest reply', () => {
  const chat = excerpt([user('one'), assistant('old'), user('a skill', 'skill-invocation'), ...['2', '3', '4', '5', '6'].map(word => user(word)), assistant('working on it'), assistant(`${'x'.repeat(9_000)}Shall I start?`)])!
  assert.deepEqual(chat.userMessages, ['2', '3', '4', '5', '6'])
  assert.ok(chat.reply.endsWith('Shall I start?') && chat.reply.length === 6_000)
  assert.equal(excerpt([user('one'), assistant('old'), user('two')]), undefined, 'no reply yet')
})

test('a reply counts only when it ended normally and nothing came after it', () => {
  const after = (...events: SessionEvent[]) => events.reduce<number | null>((state, event) => replyProjection.apply(state, event), null)
  assert.equal(after(start, end(7)), 7)
  assert.equal(after(start, end(7), start), null)
  assert.equal(after(start, end(7, 'aborted')), null)
  assert.equal(after(start, end(7, 'error')), null)
})

/** The component in a dsh whose model answers with `answer`. */
async function run(answer: () => Promise<string>, { preset = 'factory', origin = 'user' } = {}) {
  mock.method(EntryTree.prototype, 'create', async () => {})
  const session = {
    id: 'chat', header: { origin, cwd: '/w' }, snapshotEvents: () => [user('plan it'), assistant('Shall I start?')],
    requestHeader: () => ({ config: { provider: 'p', model: 'm', reasoningEffort: 'high' } }),
  }
  const calls: any[] = []
  let handler: any
  const ctx = new Context()
  const provide = (name: string, value: object) => { ctx.provide(name as never, value as never) }
  provide('loader', {})
  provide('sessions', { get: (id: string) => id === 'chat' ? session : undefined })
  provide('agents', { get: () => ({}) })
  provide('skills', { list: async () => [{ name: 'hidden', description: 'x', invocation: { userInvocable: false } }, { name: 'implement', description: 'Build it', invocation: { userInvocable: true } }] })
  provide('sessionProjections', { register: async () => {} })
  provide('agentPresets', { presetForSession: () => preset })
  provide('webServer', { register: (route: any) => { handler = route.handler; return () => {} } })
  provide('llm', {
    prepareCall: async (config: object, signal: AbortSignal, configure: any) => ({
      config: configure(config, { reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }),
      async* stream(options: any) {
        calls.push(options)
        const value = await answer()
        yield { type: 'block-start', index: 0, blockType: 'text' }
        yield { type: 'text-delta', index: 0, text: value }
        yield { type: 'block-end', index: 0, block: { type: 'text', text: value } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    }),
  })
  await ctx.plugin(suggestions)
  return {
    calls,
    emit: (event: SessionEvent) => { ctx.emit('session/event', session as never, event) },
    ask: async (reply: number, id = 'chat'): Promise<string | null> => {
      let body = ''
      await handler({ url: `/nived-factory/suggestion?session=${id}&reply=${reply}` }, { writeHead() { return this }, end(value: string) { body = value } })
      return JSON.parse(body).text
    },
  }
}

test('a reply gets one request, however often browsers ask', async () => {
  const dsh = await run(async () => 'NEXT: yes, start')
  assert.equal(await dsh.ask(7), null, 'a reply from before dsh started')
  dsh.emit(end(7))
  assert.equal(dsh.calls.length, 0, 'nothing before a browser asks')
  assert.deepEqual(await Promise.all([dsh.ask(7), dsh.ask(7)]), ['yes, start', 'yes, start'])
  assert.equal(await dsh.ask(7), 'yes, start')
  assert.equal(await dsh.ask(6), null)
  assert.equal(await dsh.ask(7, 'other'), null)
  assert.equal(dsh.calls.length, 1)
  const [{ reasoningEffort, model, messages }] = dsh.calls
  assert.deepEqual([reasoningEffort, model], ['low', 'm'])
  assert.deepEqual(JSON.parse(messages[0].content[0].text), { userMessages: ['plan it'], reply: 'Shall I start?', commands: ['/implement: Build it'] })
})

test('a failed request stays silent and is not repeated', async () => {
  const dsh = await run(async () => { throw new Error('no network') })
  dsh.emit(end(7))
  assert.equal(await dsh.ask(7), null)
  assert.equal(await dsh.ask(7), null)
  assert.equal(dsh.calls.length, 1)
})

test('a new message drops the suggestion that is being written', async () => {
  const dsh = await run(async () => { await wait(50); return 'NEXT: too late' })
  dsh.emit(end(7))
  const old = dsh.ask(7)
  await wait(10)
  dsh.emit(start)
  assert.equal(await old, null)
  assert.equal(await dsh.ask(7), null)
})

test('other presets, subagents and stopped replies get none', async () => {
  for (const [options, event] of [[{ preset: 'standard' }, end(7)], [{ origin: 'subagent' }, end(7)], [{}, end(7, 'aborted')]] as const) {
    const dsh = await run(async () => 'NEXT: yes', options)
    dsh.emit(event)
    assert.equal(await dsh.ask(7), null)
    assert.equal(dsh.calls.length, 0)
  }
})

test('Tab, the right arrow and a tap take the suggestion, and other keys keep their use', async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../src/client/suggestion.tsx', import.meta.url))],
    bundle: true, write: false, format: 'iife', globalName: 'client', external: ['react'], jsx: 'transform',
    // Stands in for React, which comes from dsh: components run once and make real elements.
    banner: { js: `const effects = [], require = () => ({
      useRef: () => ({ current: null }), useEffect: (effect) => { effects.push(effect) },
      createElement(tag, props, ...children) {
        if (typeof tag === 'function') return tag(props)
        const element = document.createElement(tag); element.append(...children)
        if (props?.ref) props.ref.current = element
        if (props?.onClick) element.onclick = props.onClick
        if (props && 'data-factory-suggestion' in props) element.setAttribute('data-factory-suggestion', '')
        return element
      } });` },
  })
  const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true })
  try {
    const page = await browser.newPage()
    await page.setContent('<div data-input-scroll><div id="box" contenteditable></div></div><button>next</button>')
    await page.evaluate(`${outputFiles[0]!.text}; window.taken = []
      const slots = {}, ctx = { slots: { inject: (name, register) => register(), register: ({ name, select }, component) => { slots[name] = { select, component }; return () => { delete slots[name] } } } }
      window.fetch = async () => ({ json: async () => ({ text: 'yes, start' }) })
      client.apply(ctx)
      slots['conversation.session.header.utilities'].component({ sessionId: 'chat', useSession: select => select({ running: false, pendingSubmissions: [] }),
        useProjection: (key, select = value => value) => select({ agentPreset: 'factory', 'nived-factory-reply': 7, goal: null, plan: { active: false, pending: false } }[key]) })
      effects.splice(0).forEach(effect => effect())
      window.shown = new Promise(resolve => setTimeout(() => {
        const { select, component } = slots['conversation.input.placeholder']
        document.querySelector('[data-input-scroll]').append(component({ matched: select({ sessionId: 'chat' }), inputActions: { setDraft: text => taken.push(text) } }))
        effects.splice(0).forEach(effect => effect())
        resolve(select({ sessionId: 'other' }))
      }))`)
    assert.equal(await page.evaluate('shown'), null, 'another chat keeps its own hint')
    const taken = () => page.evaluate('taken.splice(0)')
    await page.focus('#box')
    for (const key of ['Shift+ArrowRight', 'Control+ArrowRight', 'ArrowLeft', 'Enter', 'a']) await page.keyboard.press(key)
    assert.deepEqual(await taken(), [])
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowRight')
    assert.deepEqual(await taken(), ['yes, start', 'yes, start'])
    assert.equal(await page.evaluate('document.activeElement.id'), 'box')
    await page.click('[data-factory-suggestion]')
    assert.deepEqual(await taken(), ['yes, start'])
  } finally {
    await browser.close()
  }
})
