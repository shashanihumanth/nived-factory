/** Live data for the dashboard: the run as the host sends it, and a clock. */
import * as React from 'react'
import { useStream } from '../../client/stream.ts'
import type { TicketDetails } from '../github.ts'
import type { RunView } from '../run.ts'
import { duration } from './format.ts'

const ROUTE = '/nived-factory/dashboard'

export function useRun(session: string): { run: RunView | undefined, lost: boolean } {
  const { data, lost } = useStream<RunView>(`${ROUTE}/run?session=${encodeURIComponent(session)}`)
  return { run: data, lost }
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
