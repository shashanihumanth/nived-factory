/** Puts the Memory tab beside dsh's own in every main Factory chat while Memory is on. */
import * as React from 'react'
import { addChatTab, type SlotsContext } from '../../client/chat-tab.tsx'
import type { TimelineEntry } from '../timeline.ts'
import { MemoryView } from './MemoryView.tsx'

interface SessionProps {
  sessionId: string
  /** The timeline is null in the chats of subagents, and undefined while Memory is off. */
  useProjection(key: 'nived-factory-memory'): TimelineEntry[] | null | undefined
  useProjection(key: 'agentPreset'): unknown
}

export function apply(ctx: SlotsContext): void {
  const View = ({ sessionId, useProjection }: SessionProps) =>
    <MemoryView key={sessionId} session={sessionId} timeline={useProjection('nived-factory-memory') ?? []} />
  addChatTab<SessionProps>(ctx, { id: 'nived-factory-memory', order: 21, label: 'Memory' }, View, ({ useProjection }) => {
    const on = useProjection('nived-factory-memory') != null
    return useProjection('agentPreset') === 'factory' && on
  })
}
