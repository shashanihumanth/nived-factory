/** Live data for the dashboard: the run as the host sends it, and a clock. */
import * as React from 'react'
import type { TicketDetails } from '../github.ts'
import type { RunView } from '../run.ts'
import { duration } from './format.ts'

const ROUTE = '/nived-factory/dashboard'

/** `lost` means that dsh does not answer. The browser keeps trying until it does. */
export function useRun(session: string): { run: RunView | undefined, lost: boolean } {
  const [run, setRun] = React.useState<RunView>()
  const [lost, setLost] = React.useState(false)
  React.useEffect(() => {
    setRun(undefined)
    setLost(false)
    const source = new EventSource(`${ROUTE}/run?session=${encodeURIComponent(session)}`)
    // The first message holds every part, later ones only the parts that changed.
    source.onmessage = ({ data }) => { setRun(old => ({ ...old, ...JSON.parse(data) })) }
    source.onopen = () => { setLost(false) }
    source.onerror = () => { setLost(true) }
    return () => { source.close() }
  }, [session])
  return { run, lost }
}

export async function loadTicket(session: string, number: number, signal: AbortSignal): Promise<TicketDetails> {
  const response = await fetch(`${ROUTE}/ticket?session=${encodeURIComponent(session)}&number=${number}`, { signal })
    .catch(() => { throw new Error('dsh does not answer.') })
  const body = await response.json()
  if (!response.ok) throw new Error(body.problem)
  return body
}

const never = () => () => {}

function everySecond(listener: () => void): () => void {
  const timer = setInterval(listener, 1000)
  return () => { clearInterval(timer) }
}

/** How long something took, or has taken so far. It draws again only when its text changes. */
export function Elapsed({ from, to }: { from: number, to: number | null }) {
  return React.useSyncExternalStore(to === null ? everySecond : never, () => duration((to ?? Date.now()) - from))
}
