/** Runs commands as Factory's shell does, inside the file limits that dsh sets on Linux. */
import { spawn } from 'node:child_process'
import { mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { SandboxPolicy } from '@deepseek-ai/dsh-sandbox'
import { bwrapRunnerArgv } from '@deepseek-ai/dsh-util-bwrap'
import FactoryShell from '../src/shell.ts'

export const temporaryFolder = () => realpathSync(mkdtempSync(join(tmpdir(), 'nived-factory-')))

/** Loads the shell with the dsh services it needs. */
export async function loadShell(mode: string, sections: { text: string }[] = []): Promise<FactoryShell> {
  const ctx = new Context()
  ctx.provide('subprocess', {} as never)
  ctx.provide('sandbox', {} as never)
  ctx.provide('sandboxPolicy', { defaultMode: mode, resolve: () => ({ mode, workspaceRoot: '/' }) } as never)
  ctx.provide('systemPrompt', { getSectionOrder: () => 0, section: (section: { text: string }) => sections.push(section) } as never)
  await ctx.plugin(FactoryShell, {} as never)
  return ctx.get('shell') as FactoryShell
}

export async function run(shell: FactoryShell, workspaceRoot: string, command: string): Promise<{ code: number | null, output: string }> {
  const spec = shell.resolve({ command, workdir: workspaceRoot, sandboxPolicy: { mode: 'workspace-write', workspaceRoot } })
  const [program, ...args] = [...bwrapRunnerArgv(spec.sandboxPolicy as SandboxPolicy), '--', 'bash', '-c', spec.command]
  const child = spawn(program!, args, { cwd: spec.workdir, env: { ...process.env, ...spec.env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output += chunk })
  const code = await new Promise<number | null>((resolve, reject) => child.on('error', reject).on('close', resolve))
  return { code, output }
}
