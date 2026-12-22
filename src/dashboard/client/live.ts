/** Live data for the dashboard: the run as the host sends it, and a clock. */
import * as React from 'react'
import type { TicketDetails } from '../github.ts'
import type { RunView } from '../run.ts'
import { duration } from './format.ts'

const ROUTE = '/nived-factory/dashboard'

export function useRun(session: string): RunView | undefined {
  const [run, setRun] = React.useState<RunView>()
  React.useEffect(() => {
    setRun(undefined)
    const source = new EventSource(`${ROUTE}/run?session=${encodeURIComponent(session)}`)
    // The first message holds every part, later ones only the parts that changed.
    source.onmessage = ({ data }) => { setRun(old => ({ ...old, ...JSON.parse(data) })) }
    return () => { source.close() }
  }, [session])
  return run
}

export async function loadTicket(session: string, number: number, signal: AbortSignal): Promise<TicketDetails> {
  const response = await fetch(`${ROUTE}/ticket?session=${encodeURIComponent(session)}&number=${number}`, { signal })
  const body = await response.json()
  if (!response.ok) throw new Error(body.problem)
  return body
}

function everySecond(listener: () => void): () => void {
  const timer = setInterval(listener, 1000)
  return () => { clearInterval(timer) }
}

/** How long something took, or has taken so far. It draws again only when its text changes. */
export function Elapsed({ from, to }: { from: number, to: number | null }) {
  return React.useSyncExternalStore(everySecond, () => duration((to ?? Date.now()) - from))
}
