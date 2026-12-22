import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

/** Runs one step that invokes the given skills; returns the prompt section of each kind of agent and the text added after the skills. */
async function step(skills: string[], decide = (messages: unknown[]): unknown => ({ kind: 'enter', messages })) {
  const ctx = new Context()
  let text: (context: object) => string = () => ''
  ctx.provide('agents', {} as never)
  ctx.provide('systemPrompt', {
    getSectionOrder: () => 2800,
    section: (added: { text: typeof text }) => { text = added.text },
  } as never)
  await ctx.plugin(pipeline)
  const messages = [message({ kind: 'user' }), ...skills.map(name => message({ kind: 'skill-invocation', name, form: 'instructions' }))]
  const decision = await ctx.waterfall(
    'agent/pre-step' as never, { messages } as never, (async () => decide(messages)) as never,
  ) as unknown as PreStepDecision
  const added = decision.kind === 'reject' ? [] : decision.messages.slice(messages.length)
  const at = (delegationDepth: number) => text({ session: { header: { delegationDepth } } })
  return { section: at(0), subagentSection: at(1), decision, added: added.map(({ content }) => JSON.stringify(content)) }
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

test('gives subagents the safety rules without the delivery steps', async () => {
  const { section, subagentSection } = await step([])
  assert.match(section, /# Factory delivery/)
  assert.ok(section.endsWith(subagentSection))
  assert.match(subagentSection, /^## Safety/)
})

test('leaves rejected steps alone', async () => {
  const rejected = { kind: 'reject' }
  assert.equal((await step(['implement'], () => rejected)).decision, rejected)
})

test('names only packaged skills and files that exist', async () => {
  for (const skill of ruleFiles) assert.ok(existsSync(join(root, 'skills', skill, 'SKILL.md')), `${skill} is not packaged`)

  const { section, subagentSection } = await step([])
  const texts = [section, subagentSection]
  for (const skill of ruleFiles) texts.push(...(await step([skill])).added)
  for (const text of texts) {
    assert.doesNotMatch(text, /\{\{/)
    for (const rest of text.split(join(root, 'pipeline/')).slice(1)) {
      const file = /^[\w.-]+/.exec(rest)?.[0] ?? ''
      assert.ok(existsSync(join(root, 'pipeline', file)), `${file} does not exist`)
    }
  }
  // Agents read these files as they are, so a placeholder in them would never be filled in.
  for (const file of readdirSync(join(root, 'pipeline')).filter(file => !['delivery.md', 'safety.md', 'skills'].includes(file))) {
    assert.doesNotMatch(readFileSync(join(root, 'pipeline', file), 'utf8'), /\{\{/, file)
  }
})

/** Runs a pipeline script against a fake `gh`; returns its result and every `gh` call that changes something. */
function runScript(script: string, args: string[], gh: string) {
  const bin = mkdtempSync(join(tmpdir(), 'pipeline-script-'))
  try {
    const log = join(bin, 'log')
    writeFileSync(log, '')
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\nlog='${log}'\n${gh}`, { mode: 0o755 })
    const result = spawnSync('bash', [join(root, 'pipeline', script), ...args], {
      encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    return { ...result, calls: readFileSync(log, 'utf8').trim().split('\n') }
  } finally {
    rmSync(bin, { recursive: true })
  }
}

// In a fork, `gh` picks the original project, where the agents' other commands and the dashboard work too.
test('leaves the choice of the repository to gh', () => {
  for (const script of ['ensure-labels.sh', 'post-report.sh', 'protect-repository.sh']) {
    const text = readFileSync(join(root, 'pipeline', script), 'utf8')
    assert.match(text, /gh repo view --json/, script)
    assert.doesNotMatch(text, /git remote/, script)
  }
})

test('creates only the labels that are missing, whatever their case', () => {
  const { status, stderr, calls } = runScript('ensure-labels.sh', [], `
case "$1 $2" in
  "repo view") echo https://github.com/example/repo ;;
  "label list") printf 'bug\\nFrontend\\np1\\n' ;;
  "label create") echo "$3" >> "$log" ;;
esac
`)
  assert.equal(status, 0, stderr)
  assert.deepEqual(calls, ['backend', 'database', 'ci', 'infra', 'docs', 'P2', 'P3', 'P4', 'enhancement', 'spec'])
})

/** A `gh` for a repository with the given visibility and ruleset id, where the call matching `broken` fails. */
const fakeRepository = (visibility: string, rulesetId: string, broken = 'nothing', allowed = false) => `
case "$*" in
  *nameWithOwner*) echo example/repo ;;
  *workflow\\ --jq*) echo ${allowed} ;;
  *visibility*) echo ${visibility} ;;
  *rulesets\\ --jq*) echo ${rulesetId} ;;
  *${broken}*) echo "not allowed" >&2; exit 1 ;;
  *--input*) echo "$* $(tr -d ' \\n')" >> "$log" ;;
  *) echo "$*" >> "$log" ;;
esac
`

test('protects a public repository and updates its own ruleset', () => {
  const created = runScript('protect-repository.sh', ['test', 'Lint and build'], fakeRepository('PUBLIC', ''))
  assert.equal(created.status, 0, created.stdout + created.stderr)
  assert.equal(created.calls.length, 8)
  const ruleset = created.calls.at(-1) ?? ''
  assert.match(ruleset, /-X POST repos\/example\/repo\/rulesets /)
  assert.match(ruleset, /"required_status_checks":\[\{"context":"test"\},\{"context":"Lintandbuild"\}\]/)

  const updated = runScript('protect-repository.sh', ['test'], fakeRepository('PUBLIC', '7'))
  assert.match(updated.calls.at(-1) ?? '', /-X PUT repos\/example\/repo\/rulesets\/7 /)

  const unnamed = runScript('protect-repository.sh', [], fakeRepository('PUBLIC', '7'))
  assert.equal(unnamed.status, 0)
  assert.ok(!unnamed.calls.some(call => call.includes('rulesets')), 'a run without names must not weaken the ruleset')
})

test('lets workflows open pull requests only when asked, and keeps an earlier yes', () => {
  const permission = (...args: string[]) => runScript('protect-repository.sh', args, fakeRepository('PRIVATE', '')).calls.at(-1) ?? ''
  assert.match(runScript('protect-repository.sh', ['test'], fakeRepository('PRIVATE', '', 'nothing', true)).calls.at(-1) ?? '', /can_approve_pull_request_reviews=true/)
  // As a check name it would be required forever and never report.
  const misplaced = runScript('protect-repository.sh', ['test', '--allow-workflow-pull-requests'], fakeRepository('PUBLIC', ''))
  assert.equal(misplaced.status, 2)
  assert.deepEqual(misplaced.calls, [''])
  assert.match(permission('test'), /can_approve_pull_request_reviews=false/)
  assert.match(permission('--allow-workflow-pull-requests', 'test'), /can_approve_pull_request_reviews=true/)
})

/** Posts a report through a `gh` that publishes the given text. */
function postReport(report: string, published: string) {
  const folder = mkdtempSync(join(tmpdir(), 'report-'))
  try {
    writeFileSync(join(folder, 'report.md'), report)
    writeFileSync(join(folder, 'published.md'), published)
    return runScript('post-report.sh', ['7', join(folder, 'report.md')], `
case "$2" in
  view) [ "$1" != repo ] || { echo https://github.com/example/repo; exit; } ;;
esac
case "$2" in
  comment) pwd >> "$log"; echo "$*" >> "$log" ;;
  view) cat '${folder}/published.md' ;;
esac
`)
  } finally {
    rmSync(folder, { recursive: true })
  }
}

test('attaches each local image of a report once', () => {
  const uploaded = '## What changed\n![a](https://github.com/user-attachments/assets/1)'
  const { status, stderr, stdout, calls } = postReport('## What changed\n| ![a](./v/a b.png) | ![b](./v/b.png) |\n![a](./v/a b.png) ![c](https://example.com/c.png)\n', uploaded)
  assert.equal(status, 0, stderr)
  assert.match(stdout, /with 1 uploaded images/)
  assert.match(calls[0] ?? '', /report-/)
  assert.equal(calls[1], 'issue comment 7 --repo https://github.com/example/repo --body-file report.md --attach ./v/a b.png --attach ./v/b.png')

  assert.equal(postReport('## What changed\nNo images.\n', '## What changed').calls[1], 'issue comment 7 --repo https://github.com/example/repo --body-file report.md')
})

test('fails when the published report is missing or shows local files', () => {
  const broken = postReport('## What changed\n', '## What changed\n![a](./v/a.png)')
  assert.equal(broken.status, 1)
  assert.match(broken.stderr, /never uploaded:\n\.\/v\/a\.png/)
  assert.match(postReport('## What changed\n', '').stderr, /has no report/)
  assert.match(postReport('## What changed\n', '## What changed\n<img width="9" src="./v/a.png">').stderr, /never uploaded:\n\.\/v\/a\.png/)
  assert.deepEqual(postReport('## What changed\n<img src="./v/a.png">\n', '').calls, [''])
  // A file without the template would be posted and then not found.
  assert.deepEqual(postReport('Done.\n', '').calls, [''])
})

test('keeps going after a failed protection but reports it, and skips what private repositories lack', () => {
  const failing = runScript('protect-repository.sh', ['test'], fakeRepository('PUBLIC', '', 'default-setup'))
  assert.equal(failing.status, 1)
  assert.match(failing.stdout, /FAILED: CodeQL code scanning: not allowed/)
  assert.match(failing.stdout, /on: protected default branch/)

  const hidden = runScript('protect-repository.sh', ['test'], fakeRepository('PRIVATE', ''))
  assert.equal(hidden.status, 0)
  assert.equal(hidden.calls.length, 3)
  assert.match(hidden.stdout, /skipped/)
})
