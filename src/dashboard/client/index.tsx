/** The package's browser half: puts the Dashboard tab beside dsh's own in every chat that runs `/implement-spec`. */
import * as React from 'react'
import type { AgentView } from '../run.ts'
import { Dashboard } from './Dashboard.tsx'

/** The parts of dsh's browser services used here. Their packages publish no types for plugins outside dsh. */
interface ClientContext {
  slots: {
    register(options: { name: string, id: string, order?: number, label?: string }, component: React.ComponentType<SessionProps>): () => void
    inject(slot: string, register: () => () => void): void
  }
  uiWorkspace: { openSession(target: string | { parentSessionId: string, childSessionId: string, mode: string }): void }
}

interface SessionProps {
  sessionId: string
  /** Null in chats without a run. */
  useProjection(key: 'nived-factory-spec-run'): object | null | undefined
}

export const inject = ['slots', 'uiWorkspace']

export function apply(ctx: ClientContext): void {
  const openChat = (session: string, target: AgentView | string): void => {
    if (typeof target !== 'string') ctx.uiWorkspace.openSession({ parentSessionId: target.parent!, childSessionId: target.id, mode: target.mode })
    else if (target !== session) ctx.uiWorkspace.openSession(target)
    // dsh gives views no way to switch to Chat, which is always its first tab.
    else document.querySelector<HTMLElement>('[data-conversation-tabs] [role=tab]')?.click()
  }
  const View = ({ sessionId }: SessionProps) => <Dashboard key={sessionId} session={sessionId} openChat={(target) => { openChat(sessionId, target) }} />

  // dsh has one list of tabs for all chats, so the tab is there only while a chat with a run is on screen.
  const shown = new Set<object>()
  let remove: (() => void) | undefined
  const update = () => {
    if (shown.size > 0) remove ??= ctx.slots.register({ name: 'conversation.view', id: 'nived-factory-dashboard', order: 20, label: 'Dashboard' }, View)
    else {
      remove?.()
      remove = undefined
    }
  }
  const Presence = ({ sessionId, useProjection }: SessionProps) => {
    const runs = useProjection('nived-factory-spec-run') != null
    React.useEffect(() => {
      if (!runs) return undefined
      const chat = {}
      shown.add(chat)
      update()
      return () => {
        shown.delete(chat)
        update()
      }
    }, [sessionId, runs])
    return null
  }
  const slot = 'conversation.session.header.utilities'
  ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, id: 'nived-factory-dashboard' }, Presence))
}
