/** Shows the suggested next message as grey text in the empty chat box, and puts it there when the user takes it. */
import * as React from 'react'

/** The parts of dsh's browser services used here. Their packages publish no types for plugins outside dsh. */
export interface ClientContext {
  slots: {
    register(options: { name: string, id?: string, select?: (owner: { sessionId: string }) => unknown }, component: React.ComponentType<any>): () => void
    inject(slot: string, register: () => () => void): () => void
  }
}

interface SessionProps {
  sessionId: string
  useSession<T>(select: (session: { running: boolean, pendingSubmissions: readonly unknown[] }) => T): T
  useProjection(key: 'agentPreset' | 'nived-factory-reply'): unknown
  useProjection<T>(key: 'goal' | 'plan', select: (value: any) => T): T
  inputActions: { setDraft(text: string): void }
}

const PLACEHOLDER = 'conversation.input.placeholder'

const css = `
[data-factory-suggestion] { display: flex; gap: 8px; align-items: center; }
[data-factory-suggestion] > span { position: absolute; clip-path: inset(50%); }
[data-factory-suggestion] > bdi { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
[data-factory-suggestion] > kbd {
  flex: none; padding: 0 5px; border: 1px solid color-mix(in srgb, currentColor 45%, transparent); border-radius: var(--dsw-radius-xs);
  font: inherit; font-size: .8em; line-height: 1.45;
}
@media (pointer: coarse) { [data-factory-suggestion] { pointer-events: auto; } }
`

/** The text of the box's hint, which is also the box's name for screen readers. */
function Hint({ text, inputActions }: { text: string } & Pick<SessionProps, 'inputActions'>) {
  const root = React.useRef<HTMLDivElement>(null)
  const take = () => { inputActions.setDraft(text) }
  React.useEffect(() => {
    // dsh hides the hint as soon as the box has text, so the keys keep their normal use at all other times.
    const box = root.current!.closest('[data-input-scroll]')!
    const onKey = (event: Event) => {
      const { key, shiftKey, ctrlKey, altKey, metaKey, isComposing } = event as KeyboardEvent
      if ((key !== 'Tab' && key !== 'ArrowRight') || shiftKey || ctrlKey || altKey || metaKey || isComposing) return
      event.preventDefault()
      event.stopPropagation()
      take()
    }
    box.addEventListener('keydown', onKey, { capture: true })
    return () => { box.removeEventListener('keydown', onKey, { capture: true }) }
  })
  return (
    <div ref={root} data-factory-suggestion="" onClick={take}>
      <style href="nived-factory-suggestion" precedence="default">{css}</style>
      <span>Suggestion: </span><bdi>{text}</bdi><span>, press </span><kbd>Tab</kbd><span> to use</span>
    </div>
  )
}

export function apply(ctx: ClientContext): void {
  const Suggestion = ({ sessionId, useSession, useProjection }: SessionProps) => {
    const reply = useProjection('nived-factory-reply')
    const factory = useProjection('agentPreset') === 'factory'
    const planning = useProjection('plan', plan => plan != null && plan.active !== plan.pending)
    const goal = useProjection('goal', value => value?.goal.phase) === 'active'
    const busy = useSession(({ running, pendingSubmissions }) => running || pendingSubmissions.length > 0)
    const wanted = typeof reply === 'number' && factory && !planning && !goal && !busy
    React.useEffect(() => {
      if (!wanted) return undefined
      const request = new AbortController()
      let remove: (() => void) | undefined
      fetch(`/nived-factory/suggestion?session=${encodeURIComponent(sessionId)}&reply=${reply}`, { signal: request.signal })
        .then(response => response.json())
        .then(({ text }: { text: string | null }) => {
          if (text === null || request.signal.aborted) return
          remove = ctx.slots.inject(PLACEHOLDER, () => ctx.slots.register(
            { name: PLACEHOLDER, select: owner => owner.sessionId === sessionId ? text : null },
            ({ matched, inputActions }) => <Hint text={matched} inputActions={inputActions} />,
          ))
        })
        // Without an answer dsh's own hint stays.
        .catch(() => {})
      return () => {
        request.abort()
        remove?.()
      }
    }, [sessionId, reply, wanted])
    return null
  }
  const slot = 'conversation.session.header.utilities'
  ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, id: 'nived-factory-suggestion' }, Suggestion))
}
