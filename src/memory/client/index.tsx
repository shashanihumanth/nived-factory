/** Puts the Memory tab beside dsh's own in every main Factory chat while Memory is on. */
import * as React from 'react'
import type { TimelineEntry } from '../timeline.ts'
import { MemoryView } from './MemoryView.tsx'

/** The parts of dsh's browser services used here. Their packages publish no types for plugins outside dsh. */
export interface ClientContext {
  slots: {
    register(options: { name: string, id: string, order?: number, label?: string }, component: React.ComponentType<SessionProps>): () => void
    inject(slot: string, register: () => () => void): () => void
  }
}

interface SessionProps {
  sessionId: string
  /** The timeline is null in the chats of subagents, and undefined while Memory is off. */
  useProjection(key: 'nived-factory-memory'): TimelineEntry[] | null | undefined
  useProjection(key: 'agentPreset'): unknown
}

export function apply(ctx: ClientContext): void {
  const View = ({ sessionId, useProjection }: SessionProps) =>
    <MemoryView key={sessionId} session={sessionId} timeline={useProjection('nived-factory-memory') ?? []} />

  // dsh has one list of tabs for all chats, so the tab is there only while a Factory chat is on screen.
  const shown = new Set<object>()
  let remove: (() => void) | undefined
  const update = () => {
    if (shown.size > 0) remove ??= ctx.slots.register({ name: 'conversation.view', id: 'nived-factory-memory', order: 21, label: 'Memory' }, View)
    else {
      remove?.()
      remove = undefined
    }
  }
  const Presence = ({ sessionId, useProjection }: SessionProps) => {
    const on = useProjection('nived-factory-memory') != null
    const factory = useProjection('agentPreset') === 'factory'
    React.useEffect(() => {
      if (!on || !factory) return undefined
      const chat = {}
      shown.add(chat)
      update()
      return () => {
        shown.delete(chat)
        update()
      }
    }, [sessionId, on, factory])
    return null
  }
  const slot = 'conversation.session.header.utilities'
  ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, id: 'nived-factory-memory' }, Presence))
}
