import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadShell, run, temporaryFolder } from './shell-harness.ts'

process.env.XDG_CACHE_HOME = temporaryFolder()
const folder = join(process.env.XDG_CACHE_HOME, 'nived-factory')

test('adds the tools folder to the policy dsh chose and keeps everything else', async () => {
  const sections: { text: string }[] = []
  const shell = await loadShell('workspace-write', sections)
  const spec = shell.resolve({
    command: 'true',
    env: { CARGO_HOME: '/mine' },
    sandboxPolicy: { mode: 'workspace-write', workspaceRoot: '/work', additionalWritableRoots: ['/work/.git'] },
  })
  assert.deepEqual(spec.sandboxPolicy, { mode: 'workspace-write', workspaceRoot: '/work', additionalWritableRoots: ['/work/.git', folder] })
  assert.equal(spec.env?.CARGO_HOME, '/mine')
  assert.equal(spec.env?.GOPATH, join(folder, 'go'))
  assert.equal(spec.env?.DOCKER_CONFIG, join(folder, 'docker'))
  assert.ok(sections[0]?.text.includes(folder))

  assert.equal(shell.resolve({ command: 'true', sandboxPolicy: { mode: 'read-only', workspaceRoot: '/work' } }).sandboxPolicy?.mode, 'read-only')
})

test('creates the folder again after the user deleted it', async () => {
  const shell = await loadShell('workspace-write')
  shell.resolve({ command: 'true' })
  rmSync(folder, { recursive: true })
  shell.resolve({ command: 'true' })
  assert.ok(existsSync(join(folder, 'runtime')))
})

test('keeps the home folder closed to commands', { skip: spawnSync('bwrap', ['--ro-bind', '/', '/', 'true']).status !== 0 }, async () => {
  const shell = await loadShell('workspace-write')
  const name = `nived-factory-test-${process.pid}`
  const { output } = await run(shell, temporaryFolder(), `touch "$CARGO_HOME-ok" && echo tools; touch ~/${name} && echo home`)
  assert.match(output, /^tools$/m)
  assert.match(output, /Read-only file system/)
  assert.ok(!existsSync(join(homedir(), name)))
})
