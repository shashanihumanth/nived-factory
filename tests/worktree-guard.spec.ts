import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import * as guard from '../src/worktree-guard.ts'

const root = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-guard-')))
after(() => rmSync(root, { recursive: true, force: true }))
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore' })
const checkout = join(root, 'repo')
const worktree = join(checkout, '.agents/worktrees/feature')
const plain = join(root, 'plain')
execFileSync('mkdir', ['-p', checkout, plain])
git(checkout, 'init', '-q', '-b', 'main')
git(checkout, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'first')
git(checkout, 'worktree', 'add', '-q', '-b', 'feature', worktree)

/** Runs one tool call from a session in `cwd`; returns the decision, where every other listener allows. */
async function call(toolName: string, cwd: string) {
  const ctx = new Context()
  ctx.provide('workingDirectory', { get: () => cwd } as never)
  await ctx.plugin(guard)
  const exec = { name: toolName, agent: { session: {} }, arguments: { name: 'next', from: 'main' } }
  return ctx.waterfall('tools/pre-execute' as never, exec as never, (async () => ({ kind: 'allow' })) as never) as Promise<{ kind: string, reason?: string }>
}

test('refuses enter_worktree only from inside a linked worktree', async () => {
  const denied = await call('enter_worktree', worktree)
  assert.equal(denied.kind, 'deny')
  assert.match(denied.reason ?? '', new RegExp(`inside the worktree ${worktree}`))
  execFileSync('mkdir', ['-p', join(worktree, 'src')])
  assert.equal((await call('enter_worktree', join(worktree, 'src'))).kind, 'deny')
  assert.equal((await call('enter_worktree', checkout)).kind, 'allow')
  assert.equal((await call('enter_worktree', plain)).kind, 'allow')
  assert.equal((await call('bash', worktree)).kind, 'allow')
})
