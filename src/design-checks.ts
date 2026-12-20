/** Runs Impeccable's design checks after an agent edits interface files, inside the same file limits as the agent's commands. */
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-sandbox'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import type {} from '@deepseek-ai/dsh-tools'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'nived-factory-design-checks': { kind: 'nived-factory-design-checks', form: 'advisory' }
  }
}

export const name = 'nived-factory-design-checks'
export const inject = ['tools', 'agents', 'sandbox', 'sandboxPolicy']

const LAUNCHER = fileURLToPath(new URL('../skills/impeccable/scripts/impeccable', import.meta.url))
const EDIT_TOOLS = new Set(['write', 'edit', 'apply_patch'])
const EDIT_TIMEOUT_MS = 5_000
const TURN_END_TIMEOUT_MS = 30_000
/** How often the checks may keep one turn going, so that an unfixed finding cannot hold it open. */
const MAX_EXTRA_STEPS = 2

const advice = (text: string) => createUserMessage({
  content: [{ type: 'text', text }],
  source: { kind: name, form: 'advisory' },
})

/** Sends one event to Impeccable and returns its findings, or an empty string when it has none or cannot run. */
async function check(ctx: Context, agent: Agent, event: object, timeout: number, signal: AbortSignal): Promise<string> {
  const { session } = agent
  const policy = ctx.sandboxPolicy.resolve({ session })
  const cwd = policy.workspaceRoot
  const limit = AbortSignal.any([signal, AbortSignal.timeout(timeout)])
  const command = ['sh', LAUNCHER, 'hook']
  // Impeccable writes a cache into the project. Without the limits, a symlink planted there would let it overwrite any file of the user.
  const [program, ...args] = policy.mode === 'danger-full-access'
    ? command
    : (await ctx.sandbox.confine(command, { ...policy, mode: policy.mode }, limit)).argv
  const child = spawn(program!, args, {
    cwd, signal: limit, env: { ...process.env, IMPECCABLE_HOOK_HARNESS: 'dsh' }, stdio: ['pipe', 'pipe', 'ignore'],
  })
  let output = ''
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => { output += chunk })
  // A check that ends early closes its input; the exit code below tells the result.
  child.stdin.on('error', () => {}).end(JSON.stringify({ session_id: session.id, cwd, ...event }))
  const code = await new Promise((done, fail) => child.on('error', fail).on('close', done))
  if (code !== 0 || output.trim() === '') return ''
  const answer = JSON.parse(output) as { hookSpecificOutput?: { additionalContext?: string } }
  return answer.hookSpecificOutput?.additionalContext?.trim() ?? ''
}

export function apply(ctx: Context): void {
  const extraSteps = new WeakMap<Agent, { turn: number, count: number }>()
  const edited = new WeakSet<Agent>()
  // Checks only advise, so a failing one must never fail the agent's work.
  const findings = (...args: Parameters<typeof check>) => check(...args).catch((error: Error) => {
    ctx.logger.warn(`Design check skipped: ${error.message}`)
    return ''
  })

  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    const { agent } = exec
    if (agent === undefined || result.isError || decision.kind !== 'accept' || !EDIT_TOOLS.has(exec.name)) return decision
    edited.add(agent)
    const { file_path: file, input } = exec.arguments as { file_path?: string, input?: string }
    const path = file && resolve(ctx.sandboxPolicy.resolve({ session: agent.session }).workspaceRoot, file)
    const text = await findings(ctx, agent, {
      hook_event_name: 'PostToolUse',
      tool_name: exec.name,
      // Impeccable reads the paths of a patch from its text, in the field that Claude Code uses for it.
      tool_input: path ? { file_path: path } : { command: input },
      tool_response: { success: true },
    }, EDIT_TIMEOUT_MS, exec.signal)
    return text === '' ? decision : { ...decision, additionalContexts: [...decision.additionalContexts ?? [], advice(text)] }
  })

  ctx.on('agent/turn-stopping', async ({ agent, turn, signal }) => {
    if (!edited.has(agent)) return
    const last = extraSteps.get(agent)
    const count = last?.turn === turn ? last.count : 0
    if (count >= MAX_EXTRA_STEPS) return
    const text = await findings(ctx, agent, { hook_event_name: 'Stop', stop_hook_active: false }, TURN_END_TIMEOUT_MS, signal)
    if (text === '' || signal.aborted) return
    extraSteps.set(agent, { turn, count: count + 1 })
    agent.steer(advice(text))
  })
}
