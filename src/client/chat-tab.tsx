/** Adds a tab beside dsh's own to the chats that need it. */
import * as React from 'react'

/** The part of dsh's browser services used here. Its package publishes no types for plugins outside dsh. */
export interface SlotsContext {
  slots: {
    register(options: { name: string, id: string, order?: number, label?: string }, component: React.ComponentType<any>): () => void
    inject(slot: string, register: () => () => void): () => void
  }
}

/** @param useWanted - a hook that tells whether the chat on screen gets the tab. */
export function addChatTab<Props extends { sessionId: string }>(
  { slots }: SlotsContext, tab: { id: string, order: number, label: string }, View: React.ComponentType<Props>, useWanted: (props: Props) => boolean,
): void {
  // dsh has one list of tabs for all chats, so the tab is there only while a chat that needs it is on screen.
  const shown = new Set<object>()
  let remove: (() => void) | undefined
  const update = () => {
    if (shown.size > 0) remove ??= slots.register({ name: 'conversation.view', ...tab }, View)
    else {
      remove?.()
      remove = undefined
    }
  }
  const Presence = (props: Props) => {
    const wanted = useWanted(props)
    React.useEffect(() => {
      if (!wanted) return undefined
      const chat = {}
      shown.add(chat)
      update()
      return () => {
        shown.delete(chat)
        update()
      }
    }, [props.sessionId, wanted])
    return null
  }
  const slot = 'conversation.session.header.utilities'
  slots.inject(slot, () => slots.register({ name: slot, id: tab.id }, Presence))
}
