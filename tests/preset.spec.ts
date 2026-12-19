import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { Config as PresetConfig } from '@deepseek-ai/dsh-agent-preset'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import * as skillFilesystem from '@deepseek-ai/dsh-skill-filesystem'
import * as preset from '../src/preset.ts'

/** Runs the component against a profile with the given rows; returns the presets it keeps registered. */
async function load(rows: object[]) {
  const ctx = new Context()
  const registered: PresetConfig[] = []
  ctx.provide('loader', { entries: () => rows.map(options => ({ options })) } as never)
  ctx.provide('agentPresets', {
    register: async (definition: PresetConfig) => {
      registered.push(definition)
      return async () => { registered.splice(registered.indexOf(definition), 1) }
    },
  } as never)
  return { registered, plugin: await ctx.plugin(preset) }
}

const standardPlugins = [
  { id: 'persona', name: 'persona', config: { prefix: 'Hello' } },
  { id: 'tool-pwsh', name: 'pwsh', disabled: { __jsExpr: "process.platform !== 'win32'" } },
]
const standardRow = { id: 'preset-standard', config: { id: 'standard', order: 1, plugins: standardPlugins } }

test('declares Factory as Standard plus its own rows and withdraws it on unload', async () => {
  const { registered, plugin } = await load([{ id: 'web' }, standardRow])
  const [factory] = registered
  assert.equal(registered.length, 1)
  assert.equal(factory?.id, 'factory')
  assert.equal(factory.name, 'Factory')
  assert.deepEqual(factory.plugins.slice(0, 2), standardPlugins)
  assert.notEqual(factory.plugins[0], standardPlugins[0], 'Factory must not share row objects with Standard')
  assert.deepEqual(factory.plugins.slice(2).map(({ id }) => id), ['nived-factory-skills'])

  await plugin.dispose()
  assert.deepEqual(registered, [])
})

test('fails with the reason when the profile has no Standard preset', async () => {
  await assert.rejects(load([{ id: 'web' }]), /needs the Standard preset/)
})

test('publishes the packaged skills', async () => {
  const { registered } = await load([standardRow])
  const row = registered[0]?.plugins.find(({ id }) => id === 'nived-factory-skills')
  const ctx = new Context()
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(skillFilesystem, row?.config as skillFilesystem.Config)

  const listed = await ctx.skills.list()
  assert.deepEqual(listed.map(({ name, source }) => ({ name, source })), [{ name: 'nived-factory', source: 'bundled' }])
  const loaded = await ctx.skills.get('nived-factory')
  assert.match(loaded?.content ?? '', /^# Nived Factory/m)
})
