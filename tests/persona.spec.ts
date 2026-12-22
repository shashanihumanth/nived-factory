import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { AssembleContext, PromptSection } from '@deepseek-ai/dsh-system-prompt'
import * as persona from '../src/persona.ts'

test('gives the persona to the main agent and not to its subagents', async () => {
  const ctx = new Context()
  let section: PromptSection | undefined
  ctx.provide('systemPrompt', {
    getSectionOrder: () => 0,
    section: (added: PromptSection) => { section = added },
  } as never)
  await ctx.plugin(persona)

  const text = section!.text as (context: AssembleContext) => string
  const at = (delegationDepth?: number) => text({ session: { header: { delegationDepth } } } as never)
  assert.match(at(), /Your name is Veda/)
  assert.equal(at(0), at())
  assert.match(at(1), /You are a subagent/)
  assert.doesNotMatch(at(1), /Veda/)
  assert.equal(at(2), at(1))
})
