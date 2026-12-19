import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import * as skills from '../src/skills.ts'

test('publishes the packaged skills while loaded and withdraws them on unload', async () => {
  const ctx = new Context()
  await ctx.plugin(SkillRegistry)
  const plugin = await ctx.plugin(skills)

  const listed = await ctx.skills.list()
  assert.deepEqual(listed.map(({ name, source }) => ({ name, source })), [{ name: 'nived-factory', source: 'bundled' }])
  const loaded = await ctx.skills.get('nived-factory')
  assert.match(loaded?.content ?? '', /^# Nived Factory/m)

  await plugin.dispose()
  assert.deepEqual(await ctx.skills.list(), [])
})
