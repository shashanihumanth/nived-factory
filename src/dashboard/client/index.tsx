/** Puts the Dashboard tab beside dsh's own in every chat that runs `/implement-spec`. */
import * as React from 'react'
import { addChatTab, type SlotsContext } from '../../client/chat-tab.tsx'
import type { AgentView } from '../run.ts'
import { Dashboard } from './Dashboard.tsx'

/** The parts of dsh's browser services used here. Their packages publish no types for plugins outside dsh. */
export interface ClientContext extends SlotsContext {
  uiWorkspace: { openSession(target: string | { parentSessionId: string, childSessionId: string, mode: string }): void }
}

interface SessionProps {
  sessionId: string
  /** Null in chats without a run. */
  useProjection(key: 'nived-factory-spec-run'): object | null | undefined
}

export function apply(ctx: ClientContext): void {
  const openChat = (session: string, target: AgentView | string): void => {
    if (typeof target !== 'string') ctx.uiWorkspace.openSession({ parentSessionId: target.parent!, childSessionId: target.id, mode: target.mode })
    else if (target !== session) ctx.uiWorkspace.openSession(target)
    // dsh gives views no way to switch to Chat, which is always its first tab.
    else document.querySelector<HTMLElement>('[data-conversation-tabs] [role=tab]')?.click()
  }
  const View = ({ sessionId }: SessionProps) => <Dashboard key={sessionId} session={sessionId} openChat={(target) => { openChat(sessionId, target) }} />
  addChatTab<SessionProps>(ctx, { id: 'nived-factory-dashboard', order: 20, label: 'Dashboard' }, View, ({ useProjection }) => useProjection('nived-factory-spec-run') != null)
}
