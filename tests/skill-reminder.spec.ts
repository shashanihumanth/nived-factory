import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type MessageSourceMap } from '@deepseek-ai/dsh-llm'
import * as skillReminder from '../src/skill-reminder.ts'

const message = (source: unknown) => createUserMessage({
  content: [{ type: 'text', text: 'Hello' }],
  source: source as MessageSourceMap['user'],
})

/** Runs one step through the component and returns the decision dsh would act on. */
async function step(source: unknown, decide = (messages: unknown[]): unknown => ({ kind: 'enter', messages })) {
  const ctx = new Context()
  ctx.provide('agents', {} as never)
  await ctx.plugin(skillReminder)
  const messages = [message(source)]
  const decision = await ctx.waterfall('agent/pre-step' as never, { messages } as never, (async () => decide(messages)) as never)
  return { messages, decision: decision as unknown as PreStepDecision }
}

test('adds the reminder after a user message', async () => {
  const { messages, decision } = await step({ kind: 'user' })
  assert.ok(decision.kind !== 'reject')
  assert.equal(decision.messages.length, 2)
  assert.equal(decision.messages[0], messages[0])
  assert.match(JSON.stringify(decision.messages[1]?.content), /available skills list/)
})

test('stays out of steps without a user message and of rejected steps', async () => {
  const { decision } = await step({ kind: 'subagent' })
  assert.ok(decision.kind !== 'reject')
  assert.equal(decision.messages.length, 1)

  const rejected = { kind: 'reject' }
  assert.equal((await step({ kind: 'user' }, () => rejected)).decision, rejected)
})
