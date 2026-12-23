import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { Config as PresetConfig } from '@deepseek-ai/dsh-agent-preset'
import SkillRegistry, { isModelInvocable } from '@deepseek-ai/dsh-skill'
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
  assert.deepEqual(
    factory.plugins.slice(2).map(({ id }) => id),
    [
      'nived-factory-skills', 'nived-factory-persona', 'nived-factory-pipeline', 'nived-factory-unattended', 'nived-factory-worktree-guard',
      'nived-factory-skill-reminder', 'nived-factory-screenshot', 'nived-factory-impeccable-engine', 'nived-factory-design-checks', 'nived-factory-memory-agent',
    ],
  )

  await plugin.dispose()
  assert.deepEqual(registered, [])
})

test('fails with the reason when the profile has no Standard preset', async () => {
  await assert.rejects(load([{ id: 'web' }]), /needs the Standard preset/)
})

test('adds the settings that skills and delivery need, inside groups too, unless Standard sets them', async () => {
  const rows = [
    { id: 'tool-skill', name: 'skill' },
    { id: 'delegation', name: 'cordis:group', config: [
      { id: 'tool-subagent', name: 'subagent', config: { provider: 'spawn' } },
      { id: 'tool-subagent-fork', name: 'subagent', config: { provider: 'fork', maxDepth: 5 } },
    ] },
  ]
  rows.push({ id: 'tool-ask-user', name: 'ask' })
  const { registered } = await load([{ id: 'preset-standard', config: { plugins: rows } }])
  assert.deepEqual(registered[0]?.plugins.slice(0, 3), [
    { id: 'tool-skill', name: 'skill', config: { catalogDescriptionMaxLength: 1024 } },
    { id: 'delegation', name: 'cordis:group', config: [
      { id: 'tool-subagent', name: 'subagent', config: { provider: 'spawn', maxDepth: 2 } },
      { id: 'tool-subagent-fork', name: 'subagent', config: { provider: 'fork', maxDepth: 5 } },
    ] },
    { id: 'tool-ask-user', name: 'ask', config: { mode: 'timed', timeout: 120 } },
  ])
})

test('gives only Factory\'s bash tool the shell with a tools folder, set up as dsh\'s own', { skip: process.platform === 'win32' }, async () => {
  const bash = { id: 'tool-bash', name: 'bash', disabled: true }
  const { registered } = await load([
    { id: 'bash-sandbox', config: { timeoutMs: 60_000 } },
    { id: 'preset-standard', config: { plugins: [bash] } },
  ])
  assert.deepEqual(registered[0]?.plugins[0], {
    id: 'nived-factory-shell-group',
    name: 'cordis:group',
    group: true,
    isolate: { shell: true },
    config: [{ id: 'nived-factory-shell', name: 'nived-factory/shell', config: { timeoutMs: 60_000 } }, bash],
  })
})

test('publishes the packaged skills', async () => {
  const { registered } = await load([standardRow])
  const row = registered[0]?.plugins.find(({ id }) => id === 'nived-factory-skills')
  const ctx = new Context()
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(skillFilesystem, row?.config as skillFilesystem.Config)

  const listed = await ctx.skills.list()
  const names = (modelInvoked: boolean) =>
    listed.filter(skill => isModelInvocable(skill) === modelInvoked).map(({ name }) => name).sort()
  assert.deepEqual(names(true), [
    'code-review', 'codebase-design', 'diagnosing-bugs', 'domain-modeling', 'grilling', 'impeccable',
    'pr', 'prototype', 'research', 'tdd', 'wizard', 'writing-for-agents',
  ])
  assert.deepEqual(names(false), [
    'ask-matt', 'grill-me', 'grill-with-docs', 'handoff', 'implement', 'implement-spec',
    'improve-codebase-architecture', 'retro', 'setup-matt-pocock-skills', 'teach', 'to-questionnaire',
    'to-spec', 'to-tickets', 'triage', 'wait-what', 'wayfinder',
  ])
  for (const { name, description } of listed) {
    assert.ok(description.length <= 1024, `${name}: dsh would cut the description short`)
    assert.ok((await ctx.skills.get(name))?.content, `${name} has no instructions`)
  }
})
