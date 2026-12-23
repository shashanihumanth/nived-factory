/**
 * Keeps a memory for Factory chats that outlives the chat: provides the store to the Factory preset's memory row,
 * and runs a background reviewer that saves what a chat taught, so that saving never depends on the agent noticing.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent-preset'
import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import { rank } from './memory/search.ts'
import { operations, problemsSection, SYSTEM, textOf, transcript, worthReviewing, type Operation, type TranscriptItem } from './memory/reviewer.ts'
import { serveTab } from './memory/tab.ts'
import type { TimelineEntry } from './memory/timeline.ts'
import { MemoryError, MemoryStore, NEARLY_FULL, SCOPES, type Memory, type Scope } from './memory/store.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /** `memories` says what the message is about, for the Memory tab. */
    'nived-factory-memory': { kind: 'nived-factory-memory', form: 'instructions' | 'notice', summary?: string, memories?: TimelineEntry[] }
  }
}
declare module '@deepseek-ai/dsh-llm/types' {
  interface LlmRequestPurposeMap {
    'memory-review': true
  }
}

export const name = 'nived-factory-memory'
export const inject = ['agentPresets', 'dshPath', 'llm']

/** The service name under which the preset's memory row finds this component. */
export const SERVICE = 'nivedFactoryMemory'

const TIMEOUT = 60_000
const MAX_TOKENS = 4_000
/** Tool steps between two reviews inside one long turn, such as an unattended run. */
export const STEPS_PER_REVIEW = 25
const RELATED = 5
const MAX_REPORTS = 8

/** A change by the reviewer: the line that the chat shows, and what it was. */
export interface Notice { text: string, entry: TimelineEntry }

/** What the preset's memory row and this component share. */
export class MemoryService {
  readonly #notices = new Map<string, Notice[]>()
  /** Memories already recalled into each chat, so that one memory is not repeated on every message. */
  readonly recalled = new Map<string, Set<string>>()
  readonly store: MemoryStore

  constructor(store: MemoryStore) {
    this.store = store
  }

  /** Queues a one-line notice for a chat. It appears at the chat's next step. */
  notify(sessionId: string, notice: Notice): void {
    this.#notices.set(sessionId, [...this.#notices.get(sessionId) ?? [], notice])
  }

  take(sessionId: string): Notice[] {
    const notices = this.#notices.get(sessionId) ?? []
    this.#notices.delete(sessionId)
    return notices
  }

  forget(sessionId: string): void {
    this.#notices.delete(sessionId)
    this.recalled.delete(sessionId)
  }
}

/**
 * Applies the reviewer's operations within its powers: it saves and updates, never deletes. Returns the notices.
 * @param before - every memory as the reviewer saw it. An update of a memory that changed since then is dropped,
 * because the reviewer built it from the old text and would undo the newer change.
 */
export function applyOperations(store: MemoryStore, cwd: string | undefined, list: readonly Operation[], before: readonly Memory[]): Notice[] {
  const seen = new Map(before.map(memory => [`${memory.scope}/${memory.name}`, JSON.stringify(memory)]))
  const notices: Notice[] = []
  const note = (action: 'saved' | 'updated', { scope, name, description }: Memory, text: string) => {
    notices.push({ text, entry: { at: Date.now(), action, scope, name, description } })
  }
  for (const operation of list) {
    try {
      if (operation.action === 'save') {
        if (store.fullness(operation.scope, cwd) >= NEARLY_FULL) continue
        if (operation.type === undefined || operation.description === undefined || operation.body === undefined) continue
        const saved = store.save(cwd, { scope: operation.scope, name: operation.name, type: operation.type, description: operation.description, body: operation.body })
        note('saved', saved, `Saved to ${saved.scope} memory: ${saved.description}`)
      } else {
        const current = store.get(operation.scope, cwd, operation.name)
        if (current === undefined || seen.get(`${operation.scope}/${operation.name}`) !== JSON.stringify(current)) continue
        const updated = store.update(cwd, operation.scope, operation.name, { type: operation.type, description: operation.description, body: operation.body })
        note('updated', updated, `Updated ${updated.scope} memory "${updated.name}": ${updated.description}`)
      }
    } catch (error) {
      // A refused change, such as a duplicate or a secret, is the store doing its job; anything else is a real fault.
      if (!(error instanceof MemoryError)) throw error
    }
  }
  return notices
}

interface ReviewState {
  /** The last event already reviewed. */
  reviewed: number
  steps: number
  running?: Promise<void>
  again?: boolean
}

export async function apply(ctx: Context): Promise<void> {
  const dshPath = ctx.get('dshPath') as (category: 'data', ...segments: string[]) => string
  const service = new MemoryService(new MemoryStore(dshPath('data', 'nived-factory-memory')))
  ctx.provide(SERVICE, service)
  // Headless dsh has no web server, and memory works there without its tab.
  ctx.inject(['loader', 'sessionProjections', 'sessionQuery', 'sessions', 'webServer'], inner => serveTab(inner, service.store))
  const states = new Map<Session, ReviewState>()
  /** The main chat of each subagent chat, nested ones included. */
  const mainOf = new Map<string, string>()
  /** Subagents' "Problems I hit" sections, by main chat, waiting for its next review. */
  const reports = new Map<string, TranscriptItem[]>()
  const stop = new AbortController()
  ctx.effect(() => () => stop.abort())

  async function review(session: Session, state: ReviewState): Promise<void> {
    const events = session.snapshotEvents()
    const last = events.at(-1)?.seq ?? state.reviewed
    const waiting = reports.get(session.id) ?? []
    // Many parallel subagents between two reviews must not make one unbounded request: the latest reports win.
    const items = [...waiting.slice(-MAX_REPORTS), ...transcript(events, state.reviewed)]
    const taken = waiting.length
    const done = () => {
      state.reviewed = last
      reports.get(session.id)?.splice(0, taken)
    }
    const route = session.requestHeader()?.config
    if (!worthReviewing(items) || route === undefined) {
      done()
      return
    }
    const cwd = session.header.cwd
    const { store } = service
    const before = store.all(cwd)
    const memories = before.map(memory => `${memory.scope}: ${memory.name} (${memory.type}) — ${memory.description}`)
    const related = rank(items.map(({ text }) => text).join('\n'), before, ({ name, description, body }) => `${name} ${description} ${body}`)
      .slice(0, RELATED).map(({ document: { scope, name, type, description, body } }) => ({ scope, name, type, description, body }))
    const input = {
      today: new Date().toISOString().slice(0, 10),
      full: SCOPES.filter((scope: Scope) => store.fullness(scope, cwd) >= NEARLY_FULL),
      memories,
      related,
      transcript: items,
    }
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(TIMEOUT)])
    const call = await ctx.llm.prepareCall(
      { provider: route.provider, model: route.model, maxTokens: MAX_TOKENS }, signal,
      (controls, { reasoning }) => {
        const lowest = reasoning?.efforts[0]?.id
        return lowest === undefined ? controls : { ...controls, reasoningEffort: lowest }
      },
    )
    const answer = new BlockAssembler()
    const message = createUserMessage({ content: [{ type: 'text', text: JSON.stringify(input) }], source: { kind: name, form: 'instructions' } })
    for await (const chunk of call.stream({ ...call.config, messages: [message], system: SYSTEM, sessionId: session.id, purpose: 'memory-review', signal })) {
      signal.throwIfAborted()
      answer.push(chunk)
    }
    if (answer.finish.kind !== 'stop') return
    for (const notice of applyOperations(store, cwd, operations(textOf(answer.blocks() as { type: string, text?: string }[])), before)) service.notify(session.id, notice)
    done()
  }

  /** Starts a review, or asks the running one to go again when it ends, so that one chat never has two at once. */
  function schedule(session: Session, state: ReviewState): void {
    if (state.running !== undefined) {
      state.again = true
      return
    }
    state.again = false
    state.running = review(session, state)
      // A failed review loses nothing: its events stay unreviewed and go into the next one.
      .catch((error: unknown) => { if (!stop.signal.aborted) ctx.logger.warn(error) })
      .finally(() => {
        state.running = undefined
        if (state.again && !stop.signal.aborted) schedule(session, state)
      })
  }

  ctx.on('session/event', (session: Session, event: SessionEvent) => {
    // Compaction's events are declared by the compaction package, which this plugin does not depend on.
    const type = event.type as string
    // Compaction drops recalled memories from the chat's context, so they may be recalled again.
    if (type === 'compaction/end') service.recalled.delete(session.id)
    if (ctx.agentPresets.presetForSession(session) !== 'factory') return
    if (session.header.origin === 'subagent') {
      const parent = session.header.parentSession
      if (parent === undefined) return
      const main = mainOf.get(parent) ?? parent
      mainOf.set(session.id, main)
      if (event.type !== 'turn/end' || event.data.reason.kind !== 'completed') return
      const reply = session.snapshotEvents().findLast(each => each.type === 'assistant/message')
      const problems = reply?.type === 'assistant/message' ? problemsSection(textOf(reply.data.message.content)) : undefined
      if (problems !== undefined) reports.set(main, [...reports.get(main) ?? [], { role: 'subagent', text: `Problems I hit: ${problems}` }])
      return
    }
    let state = states.get(session)
    if (state === undefined) {
      if (event.type !== 'turn/start') return
      // A chat first seen after a restart is reviewed from its current turn on, not from its start.
      states.set(session, state = { reviewed: event.seq, steps: 0 })
    }
    if (event.type === 'turn/end' && event.data.reason.kind === 'completed') {
      state.steps = 0
      schedule(session, state)
    } else if (type === 'compaction/start' || (event.type === 'step/end' && ++state.steps >= STEPS_PER_REVIEW)) {
      state.steps = 0
      schedule(session, state)
    }
  }, { global: true })
  ctx.on('session/disposed', (session: Session) => {
    states.delete(session)
    mainOf.delete(session.id)
    reports.delete(session.id)
    service.forget(session.id)
  }, { global: true })
}
