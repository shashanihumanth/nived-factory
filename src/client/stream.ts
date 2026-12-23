/** Live data from the host, for as long as a tab is open. */
import * as React from 'react'

const RECONNECT = 3_000

/** `lost` means that dsh does not answer. The page keeps trying until it does. */
export function useStream<T extends object>(url: string): { data: T | undefined, lost: boolean } {
  const [data, setData] = React.useState<T>()
  const [lost, setLost] = React.useState(false)
  React.useEffect(() => {
    setData(undefined)
    setLost(false)
    let source: EventSource
    let timer: ReturnType<typeof setTimeout> | undefined
    const connect = () => {
      source = new EventSource(url)
      // The first message holds every part, later ones may hold only the parts that changed.
      source.onmessage = (event) => { setData(old => ({ ...old, ...JSON.parse(event.data) })) }
      source.onopen = () => { setLost(false) }
      source.onerror = () => {
        setLost(true)
        // The browser gives up after an error answer, which dsh sends while it starts.
        if (source.readyState === EventSource.CLOSED) timer = setTimeout(connect, RECONNECT)
      }
    }
    connect()
    return () => {
      clearTimeout(timer)
      source.close()
    }
  }, [url])
  return { data, lost }
}
