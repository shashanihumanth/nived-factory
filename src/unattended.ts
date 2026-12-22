/** Refuses approval prompts while a goal is running, because the user has left and a prompt would wait for them. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-goal'
import type {} from '@deepseek-ai/dsh-user-approval'

export const name = 'nived-factory-unattended'
export const inject = ['goals']

export function apply(ctx: Context): void {
  // Asked again for each prompt, so prompts return as soon as the goal ends, is paused, or dsh restarts.
  ctx.on('approval/request', async ({ agent }, next) => {
    const goal = ctx.goals.get(agent)
    return goal?.phase === 'active' && goal.activation === 'armed' ? 'rejected' : next()
  }, { prepend: true })
}
