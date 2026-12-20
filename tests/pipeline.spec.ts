import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage, type MessageSourceMap } from '@deepseek-ai/dsh-llm'
import * as pipeline from '../src/pipeline.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const ruleFiles = readdirSync(join(root, 'pipeline/skills')).map(file => file.replace(/\.md$/, ''))

const message = (source: unknown) => createUserMessage({
  content: [{ type: 'text', text: 'Hello' }],
  source: source as MessageSourceMap['user'],
})

/** Runs one step that invokes the given skills; returns the prompt section and the text added after them. */
async function step(skills: string[], decide = (messages: unknown[]): unknown => ({ kind: 'enter', messages })) {
  const ctx = new Context()
  let section = ''
  ctx.provide('agents', {} as never)
  ctx.provide('systemPrompt', {
    getSectionOrder: () => 2800,
    section: ({ text }: { text: string }) => { section = text },
  } as never)
  await ctx.plugin(pipeline)
  const messages = [message({ kind: 'user' }), ...skills.map(name => message({ kind: 'skill-invocation', name, form: 'instructions' }))]
  const decision = await ctx.waterfall(
    'agent/pre-step' as never, { messages } as never, (async () => decide(messages)) as never,
  ) as unknown as PreStepDecision
  const added = decision.kind === 'reject' ? [] : decision.messages.slice(messages.length)
  return { section, decision, added: added.map(({ content }) => JSON.stringify(content)) }
}

test('adds the rules of each invoked skill after it, and nothing for other skills', async () => {
  const { added } = await step(['implement', 'tdd', 'implement-spec'])
  assert.equal(added.length, 2)
  assert.match(added[0] ?? '', /factory-rules skill=\\"implement\\"/)
  assert.match(added[1] ?? '', /factory-rules skill=\\"implement-spec\\"/)
  assert.deepEqual((await step(['tdd'])).added, [])
  assert.deepEqual((await step([])).added, [])
})

test('stops after planning skills only', async () => {
  const stopping: string[] = []
  for (const skill of ruleFiles) {
    if (/ends with a stop/.test((await step([skill])).added[0] ?? '')) stopping.push(skill)
  }
  assert.deepEqual(stopping.sort(), [
    'grill-me', 'grill-with-docs', 'improve-codebase-architecture', 'setup-matt-pocock-skills',
    'to-spec', 'to-tickets', 'triage', 'wayfinder',
  ])
})

test('leaves rejected steps alone', async () => {
  const rejected = { kind: 'reject' }
  assert.equal((await step(['implement'], () => rejected)).decision, rejected)
})

test('names only packaged skills and files that exist', async () => {
  for (const skill of ruleFiles) assert.ok(existsSync(join(root, 'skills', skill, 'SKILL.md')), `${skill} is not packaged`)

  const texts = [(await step([])).section]
  for (const skill of ruleFiles) texts.push(...(await step([skill])).added)
  for (const text of texts) {
    assert.doesNotMatch(text, /\{\{/)
    for (const rest of text.split(join(root, 'pipeline/')).slice(1)) {
      const file = /^[\w.-]+/.exec(rest)?.[0] ?? ''
      assert.ok(existsSync(join(root, 'pipeline', file)), `${file} does not exist`)
    }
  }
  // Agents read these files as they are, so a placeholder in them would never be filled in.
  for (const file of readdirSync(join(root, 'pipeline')).filter(file => !['delivery.md', 'skills'].includes(file))) {
    assert.doesNotMatch(readFileSync(join(root, 'pipeline', file), 'utf8'), /\{\{/, file)
  }
})

test('creates only the labels that are missing, whatever their case', () => {
  const bin = mkdtempSync(join(tmpdir(), 'ensure-labels-'))
  try {
    const log = join(bin, 'created')
    writeFileSync(join(bin, 'git'), '#!/bin/sh\necho https://github.com/example/repo\n')
    writeFileSync(join(bin, 'gh'), `#!/bin/sh
case "$1 $2" in
  "repo view") echo https://github.com/example/repo ;;
  "label list") printf 'bug\\nFrontend\\np1\\n' ;;
  "label create") echo "$3" >> '${log}' ;;
esac
`)
    chmodSync(join(bin, 'git'), 0o755)
    chmodSync(join(bin, 'gh'), 0o755)
    const { status, stderr } = spawnSync('bash', [join(root, 'pipeline/ensure-labels.sh')], {
      encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    assert.equal(status, 0, stderr)
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), [
      'backend', 'database', 'ci', 'infra', 'docs', 'P2', 'P3', 'P4', 'enhancement', 'spec',
    ])
  } finally {
    rmSync(bin, { recursive: true })
  }
})
