/** One ticket's details, over the right side of the dashboard, so the board stays in view. */
import * as React from 'react'
import type { TicketDetails } from '../github.ts'
import type { AgentView, TicketView } from '../run.ts'
import { Face } from './Face.tsx'
import { Icon } from './icons.tsx'
import { Elapsed, loadTicket } from './live.ts'
import { RichText } from './RichText.tsx'

interface Props { session: string, ticket: TicketView, tickets: TicketView[], agents: AgentView[], onOpen: (ticket: number) => void, onAgent: (agent: AgentView) => void, onClose: () => void }

export function TicketPanel({ session, ticket, tickets, agents, onOpen, onAgent, onClose }: Props) {
  const { number, column } = ticket
  const [details, setDetails] = React.useState<TicketDetails>()
  const [problem, setProblem] = React.useState<string>()
  const [attempt, setAttempt] = React.useState(0)
  const panel = React.useRef<HTMLElement>(null)

  React.useEffect(() => {
    const request = new AbortController()
    setDetails(undefined)
    setProblem(undefined)
    loadTicket(session, number, request.signal).then(setDetails, (error: Error) => { if (!request.signal.aborted) setProblem(error.message) })
    return () => { request.abort() }
    // The report arrives when the ticket moves on.
  }, [session, number, column, attempt])

  // Another ticket opened from here removes the link that had the focus.
  React.useEffect(() => { panel.current!.focus({ preventScroll: true }) }, [number])
  React.useEffect(() => {
    const root = panel.current!.closest('.nived-dashboard')!
    // Back to the card that opened the panel. It is a new element if it changed column since.
    return () => { root.querySelector<HTMLElement>(`[data-ticket="${number}"]`)?.focus({ preventScroll: true }) }
  }, [])

  const workers = agents.filter(agent => agent.ticket === number)
  const link = (blocker: number) => <button type="button" className="link" key={blocker} onClick={() => { onOpen(blocker) }}>#{blocker} {tickets.find(other => other.number === blocker)?.title}</button>
  const blocks = tickets.filter(({ blockedBy }) => blockedBy.includes(number)).map(other => other.number)
  return (
    <aside className="panel" ref={panel} tabIndex={-1} role="dialog" aria-label={`Ticket #${number}`} onKeyDown={(event) => { if (event.key === 'Escape') onClose() }}>
      <header>
        <span className="dim">#{number}</span>
        <a href={ticket.url} target="_blank" rel="noreferrer">Open on GitHub</a>
        <button type="button" className="close" aria-label="Close" onClick={onClose}><Icon name="cross" /></button>
        <h2>{ticket.title}</h2>
      </header>
      <div className="panel-body">
        {ticket.blockedBy.length > 0 && <section><h4>Blocked by</h4>{ticket.blockedBy.map(link)}</section>}
        {blocks.length > 0 && <section><h4>Blocks</h4>{blocks.map(link)}</section>}
        {workers.length > 0 && (
          <section>
            <h4>Agents</h4>
            {workers.map(agent => (
              <button type="button" className="agent small" key={agent.id} onClick={() => { onAgent(agent) }}>
                <Face agent={agent} size={28} /><span><b>{agent.title}</b><span className="doing">{agent.action}</span></span>
                <span className="figures"><Elapsed from={agent.startedAt} to={agent.endedAt} /></span>
              </button>
            ))}
          </section>
        )}
        {problem !== undefined && <div role="alert"><p className="warn">This ticket could not be read. {problem}</p><button type="button" className="link" onClick={() => { setAttempt(attempt + 1) }}>Try again</button></div>}
        {details === undefined && problem === undefined && <p className="dim" role="status">Loading from GitHub</p>}
        {details !== undefined && details.criteria.length > 0 && (
          <section>
            <h4>Acceptance criteria</h4>
            <ul className="criteria">
              {details.criteria.map(({ done, text }) => (
                <li key={text} className={done ? 'ok' : 'dim'}><Icon name={done ? 'tick' : 'ring'} /><span>{!done && <span className="unseen">Not done: </span>}{text}</span></li>
              ))}
            </ul>
          </section>
        )}
        {details !== undefined && (
          <section>
            <h4>{details.report === null ? 'Description' : 'Report'}</h4>
            <RichText html={details.report ?? details.description} without="Acceptance criteria" />
          </section>
        )}
      </div>
    </aside>
  )
}
