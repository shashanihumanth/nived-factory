/** What memory did in one chat, read from the chat's own log: what was recalled, saved, updated and deleted. */
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import { z } from 'zod'
import { textOf } from './reviewer.ts'
import { SCOPES } from './store.ts'

const entrySchema = z.object({
  at: z.number(),
  action: z.enum(['recalled', 'saved', 'updated', 'deleted']),
  scope: z.enum(SCOPES),
  name: z.string(),
  description: z.string(),
})

export type TimelineEntry = z.infer<typeof entrySchema>

const stateSchema = z.object({
  /** False for the chat of a subagent, which has no Memory tab. */
  main: z.boolean(),
  /** Calls of the `memory` tool that have no result yet. */
  calls: z.array(z.string()),
  entries: z.array(entrySchema),
})

type State = z.infer<typeof stateSchema>

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /** What memory did in this chat, oldest first. Null in the chat of a subagent. */
    'nived-factory-memory': TimelineEntry[] | null
  }
}

/** shortcut: a chat keeps its latest 200 entries, page through the log if a run ever needs more. */
const KEPT = 200

const CHANGED = /^(Saved to|Updated|Deleted) (project|user) memory: ([a-z0-9-]+) — (.*)/
const READ = /^## (project|user): ([a-z0-9-]+) \([a-z]+\) — (.*)/
const ACTIONS = { 'Saved to': 'saved', Updated: 'updated', Deleted: 'deleted' } as const

/** The entry behind a result of the `memory` tool, whose first line names the memory. Lists and refusals have none. */
function fromResult(text: string, at: number): TimelineEntry[] {
  const changed = CHANGED.exec(text)
  if (changed !== null) {
    const [, verb, scope, name, description] = changed
    return [{ at, action: ACTIONS[verb as keyof typeof ACTIONS], scope: scope as TimelineEntry['scope'], name: name!, description: description! }]
  }
  const read = READ.exec(text)
  return read === null ? [] : [{ at, action: 'recalled', scope: read[1] as TimelineEntry['scope'], name: read[2]!, description: read[3]! }]
}

export function fold(state: State, event: SessionEvent): State {
  const add = (entries: TimelineEntry[]) => [...state.entries, ...entries].slice(-KEPT)
  if (event.type === 'user/message') {
    const { source } = event.data
    return source.kind === 'nived-factory-memory' && source.memories !== undefined ? { ...state, entries: add(source.memories) } : state
  }
  if (event.type === 'tool/call') return event.data.name === 'memory' ? { ...state, calls: [...state.calls, event.data.callId] } : state
  if (event.type !== 'tool/result') return state
  const { toolCallId, isError, content } = event.data.message
  if (!state.calls.includes(toolCallId)) return state
  return {
    ...state,
    calls: state.calls.filter(id => id !== toolCallId),
    entries: isError === true ? state.entries : add(fromResult(textOf(content as readonly { type: string }[]), event.time)),
  }
}

export const timelineProjection = {
  key: 'nived-factory-memory',
  stateVersion: 1,
  stateSchema,
  init: header => ({ main: header.origin !== 'subagent', calls: [], entries: [] }),
  apply: fold,
  wire: { viewSchema: z.array(entrySchema).nullable(), view: state => state.main ? state.entries : null },
} satisfies ProjectionDefinition<'nived-factory-memory', State>
