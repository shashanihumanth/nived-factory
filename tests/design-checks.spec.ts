import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import * as designChecks from '../src/design-checks.ts'

/** Stands in for Impeccable: answers with the event it received. */
const ECHO = `let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify({hookSpecificOutput:{additionalContext:s}})))`

/** Loads the component with a sandbox that runs `script` instead of the command it is asked to confine. */
async function load(script = ECHO) {
  const ctx = new Context()
  const confined: { argv: readonly string[], policy: unknown }[] = []
  const steered: unknown[] = []
  const policy = { mode: 'workspace-write', workspaceRoot: process.cwd() }
  ctx.provide('tools', {} as never)
  ctx.provide('agents', {} as never)
  ctx.provide('sandboxPolicy', { resolve: () => policy } as never)
  ctx.provide('sandbox', { confine: async (argv: readonly string[], policy: unknown) => {
    confined.push({ argv, policy })
    return { argv: [process.execPath, '-e', script] }
  } } as never)
  await ctx.plugin(designChecks)
  const agent = { session: { id: 's1' }, steer: (message: unknown) => steered.push(message) }
  const signal = new AbortController().signal
  return {
    confined, steered, policy,
    edit: async (name: string, args: object, result = {}) => await ctx.waterfall(
      'tools/post-execute' as never, { agent, name, arguments: args, signal } as never, result as never,
      (async () => ({ kind: 'accept' })) as never,
    ) as unknown as { kind: string, additionalContexts?: { content: { text: string }[] }[] },
    endTurn: (turn: number) => ctx.serial('agent/turn-stopping' as never, { agent, turn, signal } as never),
  }
}

test('checks edited files under the limits of the session and adds the findings', async () => {
  const { edit, confined, policy } = await load()
  const event = async (name: string, args: object) =>
    JSON.parse((await edit(name, args)).additionalContexts?.[0]?.content[0]?.text ?? '{}')
  const written = await event('write', { file_path: 'src/app.css', content: '' })
  assert.equal(written.session_id, 's1')
  assert.equal(written.tool_input.file_path, `${process.cwd()}/src/app.css`)
  assert.equal((await event('apply_patch', { input: '*** Begin Patch' })).tool_input.command, '*** Begin Patch')
  assert.equal(confined.length, 2)
  assert.deepEqual(confined[0]?.policy, policy)
  assert.match(confined[0]?.argv[1] ?? '', /skills\/impeccable\/scripts\/impeccable$/)
})

test('leaves other tools, failed edits and failed checks alone', async () => {
  const { edit, confined } = await load()
  assert.deepEqual(await edit('bash', { command: 'ls' }), { kind: 'accept' })
  assert.deepEqual(await edit('write', { file_path: 'a.css' }, { isError: true }), { kind: 'accept' })
  assert.equal(confined.length, 0)
  for (const script of ['process.exit(1)', 'console.log("no JSON")', '']) {
    assert.deepEqual(await (await load(script)).edit('write', { file_path: 'a.css' }), { kind: 'accept' })
  }
})

test('continues a turn at most twice, and only after an edit', async () => {
  const { edit, endTurn, steered } = await load()
  await endTurn(1)
  assert.equal(steered.length, 0)
  await edit('edit', { file_path: 'a.css' })
  for (const turn of [1, 1, 1, 2]) await endTurn(turn)
  assert.equal(steered.length, 3)
})
