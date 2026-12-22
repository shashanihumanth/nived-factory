import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import * as unattended from '../src/unattended.ts'

/** Asks for one approval while the agent has the given goal; returns the outcome, where the user would say yes. */
async function ask(goal?: { phase: string, activation: string }) {
  const ctx = new Context()
  ctx.provide('goals', { get: () => goal } as never)
  await ctx.plugin(unattended)
  return ctx.waterfall('approval/request' as never, { agent: {}, toolName: 'bash' } as never, (async () => 'allowed-once') as never)
}

test('refuses approval prompts only while a goal is running', async () => {
  assert.equal(await ask({ phase: 'active', activation: 'armed' }), 'rejected')
  assert.equal(await ask(), 'allowed-once')
  assert.equal(await ask({ phase: 'paused', activation: 'disarmed' }), 'allowed-once')
  // After a restart the goal is still active, but the user is back.
  assert.equal(await ask({ phase: 'active', activation: 'disarmed' }), 'allowed-once')
  assert.equal(await ask({ phase: 'complete', activation: 'disarmed' }), 'allowed-once')
})
