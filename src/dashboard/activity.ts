/** What one session's log says about a spec run: whether it leads one, what its agent does now, and which agents it started. */
import { basename } from 'node:path'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import { z } from 'zod'

const activitySchema = z.object({
  /** Each `/implement-spec` the user started here. `spec` is null until the log names its issue. */
  runs: z.array(z.object({ spec: z.number().nullable(), at: z.number() })),
  /** The issue number in the user's latest message, which arrives just before the skill. */
  mentioned: z.number().nullable(),
  working: z.boolean(),
  turns: z.number(),
  /** How the last turn ended. */
  ended: z.string().nullable(),
  startedAt: z.number().nullable(),
  /** The latest time the agent did something. */
  activeAt: z.number().nullable(),
  model: z.string().nullable(),
  tokens: z.number(),
  action: z.string().nullable(),
  /** The approval or question that holds the agent up. */
  waiting: z.object({ kind: z.enum(['approval', 'question']), id: z.string(), reason: z.string() }).nullable(),
  children: z.array(z.object({ id: z.string(), name: z.string(), label: z.string(), mode: z.string(), at: z.number() })),
  worktrees: z.array(z.object({ path: z.string(), branch: z.string(), at: z.number() })),
})

export type Activity = z.infer<typeof activitySchema>

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /** The spec that this chat leads, null in every other chat. */
    'nived-factory-spec-run': { spec: number | null, at: number } | null
  }
}

const ISSUE = /(?:#|\bissues?[\s/#]+|\bspec[\s#]+)(\d+)\b/i
/** The integration branch that the delivery rules prescribe. */
const SPEC_BRANCH = /^spec-(\d+)-/

/** A tool call in a few words. */
export function describe(tool: string, rawArguments: string): string {
  let input: Record<string, unknown> = {}
  try { input = JSON.parse(rawArguments) ?? {} } catch { /* The model can write broken JSON. */ }
  const file = basename(String(input.file_path ?? input.path ?? '')) || 'a file'
  const command = String(input.command ?? '')
  switch (tool) {
    case 'bash': {
      if (/playwright|\be2e\b/.test(command)) return 'Running browser tests'
      if (/\bgh pr checks\b/.test(command)) return 'Watching CI'
      if (/\bgh\b|post-report/.test(command)) return 'Updating GitHub'
      const git = /\bgit (commit|push|merge|fetch|rebase)\b/.exec(command)
      if (git) return `Git: ${git[1]}`
      if (/\btests?\b|vitest|pytest/.test(command)) return 'Running tests'
      if (/\blint|\btsc\b|typecheck|\bcheck\b/.test(command)) return 'Running checks'
      if (/\bbuild\b/.test(command)) return 'Building the app'
      return 'Running a command'
    }
    case 'read': return `Reading ${file}`
    case 'edit': return `Editing ${file}`
    case 'write': return `Writing ${file}`
    case 'apply_patch': return 'Editing files'
    case 'grep': case 'glob': return 'Searching the code'
    case 'screenshot': return 'Taking screenshots'
    case 'read_image': return 'Checking a screenshot'
    case 'skill': return 'Loading a skill'
    case 'enter_worktree': return 'Entering its worktree'
    case 'web_search': case 'web_fetch': return 'Reading the web'
    case 'subagent': return 'Starting an agent'
    case 'wait_agent': return 'Waiting for agents'
    case 'send_message': return 'Reporting back'
    case 'ask_user_question': return 'Asking you a question'
    default: return `Using ${tool.replaceAll('_', ' ')}`
  }
}

const patchRun = (state: Activity, spec: number): Activity =>
  ({ ...state, runs: state.runs.with(-1, { ...state.runs.at(-1)!, spec }) })

export function fold(state: Activity, event: SessionEvent): Activity {
  const { time: at } = event
  // Plugins own these records, so their types are not known here.
  const { type, data } = event as { type: string, data: any }
  switch (type) {
    case 'user/message': {
      const { source, content } = data
      if (source.kind === 'skill-invocation' && source.name === 'implement-spec') {
        return { ...state, runs: [...state.runs, { spec: state.mentioned, at }], mentioned: null }
      }
      if (source.kind !== 'user') return state
      const text = content.map((block: { text?: string }) => block.text ?? '').join(' ')
      const issue = ISSUE.exec(text)?.[1]
      return { ...state, mentioned: issue === undefined ? null : Number(issue) }
    }
    case 'plugin:worktree/created':
    case 'plugin:worktree/entered': {
      const { path, branch } = data
      if (typeof path !== 'string' || typeof branch !== 'string') return state
      const spec = SPEC_BRANCH.exec(branch)?.[1]
      const next = spec !== undefined && state.runs.length > 0 ? patchRun(state, Number(spec)) : state
      return next.worktrees.some(tree => tree.path === path) ? next : { ...next, worktrees: [...next.worktrees, { path, branch, at }] }
    }
    case 'subagent/catalog': {
      const child = { id: data.childId, name: data.name ?? '', label: data.label ?? data.name ?? 'Agent', mode: data.mode, at }
      return { ...state, children: [...state.children, child] }
    }
    case 'model/selection': return { ...state, model: data.model }
    case 'turn/start': return { ...state, working: true, turns: state.turns + 1, ended: null, startedAt: state.startedAt ?? at, activeAt: at }
    case 'turn/end': return { ...state, working: false, ended: data.reason.kind, waiting: null, activeAt: at }
    case 'assistant/message': {
      const { usage } = data
      return { ...state, activeAt: at, tokens: state.tokens + (usage?.inputTokens ?? 0) + (usage?.cacheReadTokens ?? 0) + (usage?.outputTokens ?? 0) }
    }
    case 'tool/call': {
      const next: Activity = { ...state, activeAt: at, action: describe(data.name, data.arguments) }
      if (data.name === 'ask_user_question') next.waiting = { kind: 'question', id: data.callId, reason: '' }
      // A run whose prompt named no issue: the lead opens the spec first.
      const viewed = next.runs.at(-1)?.spec === null && data.name === 'bash' ? /\bgh issue view (\d+)/.exec(data.arguments)?.[1] : undefined
      return viewed === undefined ? next : patchRun(next, Number(viewed))
    }
    case 'tool/result': return state.waiting?.id === data.message.toolCallId ? { ...state, waiting: null } : state
    case 'approval/asked': return { ...state, waiting: { kind: 'approval', id: data.id, reason: (data.reason ?? '').slice(0, 300) } }
    case 'approval/decided': return state.waiting?.id === data.id ? { ...state, waiting: null } : state
    default: return state
  }
}

export const initial = (): Activity => ({
  runs: [], mentioned: null, working: false, turns: 0, ended: null, startedAt: null, activeAt: null, model: null, tokens: 0,
  action: null, waiting: null, children: [], worktrees: [],
})

/** dsh keeps this folded state for each session, so an old run opens without reading its whole log again. */
export const activityProjection = {
  key: 'nived-factory-spec-run',
  stateVersion: 2,
  stateSchema: activitySchema,
  init: initial,
  apply: fold,
  wire: {
    viewSchema: z.object({ spec: z.number().nullable(), at: z.number() }).nullable(),
    view: state => state.runs.at(-1) ?? null,
  },
} satisfies ProjectionDefinition<'nived-factory-spec-run', Activity>
