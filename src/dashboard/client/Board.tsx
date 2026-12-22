/** The board: one column for each state, cards that travel when their state changes, and dotted lines between tickets that wait for each other. */
import * as React from 'react'
import type { AgentView, Column, TicketView } from '../run.ts'
import { Face } from './Face.tsx'
import { Elapsed } from './live.ts'

const COLUMNS: readonly (readonly [Column, string])[] = [
  ['blocked', 'Blocked'], ['ready', 'Ready'], ['building', 'Building'], ['merging', 'Merging'], ['done', 'Done'],
]
const EMPTY: Record<Column, string> = {
  blocked: 'Nothing is blocked', ready: 'Nothing is waiting for an agent', building: 'Nobody is building', merging: 'Nothing to merge', done: 'Nothing merged yet',
}
/** Labels that steer the pipeline and say nothing about the work. */
const HIDDEN_LABELS = new Set(['enhancement', 'ready-for-agent'])

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Props { tickets: TicketView[], agents: AgentView[], onOpen: (ticket: number) => void }
interface Line { to: number, path: string, label: { x: number, y: number } | null }
interface State { from: number | null, lines: Line[] }

export class Board extends React.Component<Props, State, Map<number, DOMRect>> {
  override state: State = { from: null, lines: [] }
  private readonly board = React.createRef<HTMLDivElement>()
  /** The moving card that has the keyboard focus. */
  private focused: number | null = null

  private card(ticket: number): HTMLElement | null {
    return this.board.current?.querySelector(`[data-ticket="${ticket}"]`) ?? null
  }

  override getSnapshotBeforeUpdate(before: Props): Map<number, DOMRect> {
    const places = new Map<number, DOMRect>()
    if (before.tickets === this.props.tickets) return places
    this.focused = null
    const columns = new Map(before.tickets.map(({ number, column }) => [number, column]))
    for (const { number, column } of this.props.tickets) {
      const card = columns.has(number) && columns.get(number) !== column ? this.card(number) : null
      if (card === null) continue
      places.set(number, card.getBoundingClientRect())
      if (card === document.activeElement) this.focused = number
    }
    return places
  }

  override componentDidUpdate(before: Props, _state: State, places: Map<number, DOMRect>): void {
    for (const [ticket, place] of places) {
      const card = this.card(ticket)!
      // A card in another column is a new element, and a hidden one cannot take the focus.
      const land = ticket !== this.focused ? () => {} : () => { if (document.activeElement === document.body) card.focus({ preventScroll: true }) }
      if (reducedMotion()) land()
      else travel(card, place, land)
    }
    const { from } = this.state
    // The ticket under the pointer may have left the board.
    if (before.tickets !== this.props.tickets && from !== null) this.link(this.card(from) === null ? null : from)
  }

  private readonly link = (from: number | null): void => {
    this.setState({ from, lines: from === null ? [] : this.lines(from) })
  }

  private neighbours(ticket: number): number[] {
    const { tickets } = this.props
    return [...tickets.find(({ number }) => number === ticket)?.blockedBy ?? [], ...tickets.filter(({ blockedBy }) => blockedBy.includes(ticket)).map(({ number }) => number)]
  }

  private lines(from: number): Line[] {
    const board = this.board.current!.getBoundingClientRect()
    const place = (ticket: number) => {
      const card = this.card(ticket)!
      const { left, right, top, height } = card.getBoundingClientRect()
      const list = card.parentElement!.getBoundingClientRect()
      const middle = top + height / 2
      const y = Math.min(Math.max(middle, list.top + 8), list.bottom - 8)
      return { left: left - board.left, right: right - board.left, y: y - board.top, hidden: y !== middle }
    }
    const a = place(from)
    return this.neighbours(from).map((to) => {
      const b = place(to)
      const label = b.hidden ? { x: (b.left + b.right) / 2, y: b.y } : null
      if (Math.abs(a.left - b.left) < 5) return { to, label, path: `M${a.right - 2} ${a.y}C${a.right + 26} ${a.y} ${b.right + 26} ${b.y} ${b.right - 2} ${b.y}` }
      const [x1, x2] = b.left > a.left ? [a.right, b.left] : [a.left, b.right]
      const bend = Math.max(24, Math.abs(x2 - x1) / 2) * Math.sign(x2 - x1)
      return { to, label, path: `M${x1} ${a.y}C${x1 + bend} ${a.y} ${x2 - bend} ${b.y} ${x2} ${b.y}` }
    })
  }

  override render() {
    const { tickets, agents, onOpen } = this.props
    const { from, lines } = this.state
    const near = new Set(lines.map(({ to }) => to))
    return (
      <div className="board-scroll">
        <div className="board" ref={this.board} data-linking={lines.length > 0 || undefined}>
          {COLUMNS.map(([column, title]) => {
            const own = tickets.filter(ticket => ticket.column === column)
            if (column === 'done') own.sort((a, b) => b.mergedAt! - a.mergedAt!)
            return (
              <section className="column" key={column}>
                <h3>{title}<span>{own.length}</span></h3>
                <div className="list" onScroll={() => { if (from !== null) this.link(from) }}>
                  {own.length === 0 && <p className="empty">{EMPTY[column]}</p>}
                  {own.map(ticket => (
                    <button
                      type="button" className="card" key={ticket.number} data-ticket={ticket.number}
                      data-near={near.has(ticket.number) || undefined} data-self={from === ticket.number || undefined}
                      onPointerEnter={() => { this.link(ticket.number) }} onPointerLeave={() => { this.link(null) }}
                      onFocus={() => { this.link(ticket.number) }} onBlur={() => { this.link(null) }}
                      onClick={() => { onOpen(ticket.number) }}
                    >
                      <Card ticket={ticket} agent={agents.find(({ id }) => id === ticket.agent)} />
                    </button>
                  ))}
                </div>
              </section>
            )
          })}
          <svg className="links" aria-hidden="true">
            {lines.map(({ to, path, label }) => (
              <g key={to}>
                <path d={path} />
                {label !== null && <><rect x={label.x - 17} y={label.y - 9} width="34" height="18" rx="9" /><text x={label.x} y={label.y + 4} textAnchor="middle">#{to}</text></>}
              </g>
            ))}
          </svg>
        </div>
      </div>
    )
  }
}

function Card({ ticket, agent }: { ticket: TicketView, agent: AgentView | undefined }) {
  const { number, title, labels, tries, failed, column } = ticket
  return (
    <>
      <span className="line">
        <span>#{number}</span>
        <span className="cut">{labels.filter(label => !HIDDEN_LABELS.has(label)).slice(0, 2).join(', ')}</span>
        {column !== 'done' && (failed ? <span className="badge">Stopped</span> : tries > 1 && <span className="badge">{tries === 2 ? '2nd' : tries === 3 ? '3rd' : `${tries}th`} try</span>)}
      </span>
      <span className="title">{title}</span>
      <span className="line"><Footer ticket={ticket} agent={agent} /></span>
    </>
  )
}

function Footer({ ticket: { column, waitsFor, startedAt, mergedAt, failed }, agent }: { ticket: TicketView, agent: AgentView | undefined }) {
  if (column === 'done') return <><span className="ok">Merged</span>{startedAt !== null && mergedAt! > startedAt && <span className="end"><Elapsed from={startedAt} to={mergedAt} /></span>}</>
  if (column === 'blocked') return <span className="cut">Waits for {waitsFor.map(blocker => `#${blocker}`).join(', ')}</span>
  if (column === 'ready') return <span>Next in line</span>
  if (agent === undefined) return <span className="warn">{failed ? 'Its agent stopped' : 'Waiting for the lead'}</span>
  return <><Face agent={agent} size={22} /><span className="cut">{column === 'merging' ? 'Merging' : 'Building'} <Elapsed from={agent.startedAt} to={null} /></span></>
}

/** A copy of the card flies from its old place, above the columns, which would clip the card itself. */
function travel(card: HTMLElement, from: DOMRect, onLand: () => void): void {
  const to = card.getBoundingClientRect()
  const list = card.parentElement!.getBoundingClientRect()
  const top = Math.min(Math.max(to.top, list.top), list.bottom - to.height)
  const [x, y] = [from.left - to.left, from.top - top]
  const copy = card.cloneNode(true) as HTMLElement
  const layer = document.createElement('div')
  layer.className = 'nived-dashboard flight'
  layer.ariaHidden = 'true'
  layer.inert = true
  Object.assign(layer.style, { left: `${to.left}px`, top: `${top}px`, width: `${to.width}px`, height: `${to.height}px` })
  layer.append(copy)
  document.body.append(layer)
  card.style.visibility = 'hidden'
  const land = () => {
    layer.remove()
    card.style.visibility = ''
    onLand()
  }
  layer.animate([
    { transform: `translate(${x}px, ${y}px)` },
    { transform: `translate(${x / 2}px, ${y / 2 - 14}px) scale(1.03)`, offset: 0.45 },
    { transform: 'none' },
  ], { duration: 620, easing: 'cubic-bezier(.22, 1, .36, 1)' }).finished.then(land, land)
}
