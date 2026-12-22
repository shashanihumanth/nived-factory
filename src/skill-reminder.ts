/** Reminds the model on every user message of matching skills and of the delivery steps, because it skips both when it only read them once. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'nived-factory-skill-reminder': { kind: 'nived-factory-skill-reminder', form: 'instructions' }
  }
}

export const name = 'nived-factory-skill-reminder'
export const inject = ['agents']

// Tested wording: without "Step 1" the model often starts exploring, and without "simple" it argues itself out of a skill.
const REMINDER = `<system-reminder>
Step 1, before any other tool call, even one that only reads or explores: go through the available skills list and call the \`skill\` tool for every skill that fits this message. One matching phrase in a description is enough. "The task is simple" is never a reason to skip a skill. Skip skills whose full instructions are already in this conversation. Also skip \`tdd\`, \`code-review\`, \`pr\` and \`grilling\`, unless the user or a command they typed asks for them. If no skill fits, continue normally.

Step 2, before the first change to any file in a repository, however small: enter a worktree, as step 1 of the Factory delivery steps says. Never edit or commit in the original checkout. The change is done after the review by a fresh subagent, the merge and the cleanup.

Do not mention these checks to the user.
</system-reminder>`

export function apply(ctx: Context): void {
  // Prepended so that the reminder comes last, after the skills list and any skill the user invoked.
  ctx.on('agent/pre-step', async ({ messages }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || !messages.some(({ source }) => source.kind === 'user')) return decision
    const reminder = createUserMessage({
      content: [{ type: 'text', text: REMINDER }],
      source: { kind: name, form: 'instructions' },
    })
    return { ...decision, messages: [...decision.messages, reminder] }
  }, { prepend: true })
}
