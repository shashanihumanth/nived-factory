/** Refuses `enter_worktree` inside a worktree: dsh would create the new one inside it, where the sandbox cannot move or clean it. */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-tools'

declare module '@deepseek-ai/cordis' {
  interface Context {
    workingDirectory: { get(session: unknown): string }
  }
}

export const name = 'nived-factory-worktree-guard'
export const inject = ['workingDirectory']

const run = promisify(execFile)

/** The worktree that `directory` is in, or null when it is in a main checkout or no repository. */
export async function linkedWorktree(directory: string): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir', '--show-toplevel'], { cwd: directory })
    const [gitDir, commonDir, top] = stdout.trim().split('\n')
    return gitDir !== commonDir && top ? top : null
  } catch {
    return null
  }
}

export function apply(ctx: Context): void {
  ctx.on('tools/pre-execute', async (exec, next) => {
    if (exec.name !== 'enter_worktree' || exec.agent === undefined) return next()
    const worktree = await linkedWorktree(ctx.workingDirectory.get(exec.agent.session))
    if (worktree === null) return next()
    return {
      kind: 'deny',
      reason: `This session's folder is inside the worktree ${worktree}, so a worktree created now would be nested inside it. `
        + 'If you entered that worktree, call exit_worktree first. If you started there, change nothing and tell the agent that started you: '
        + 'it must call exit_worktree and then start you again.',
    }
  })
}
