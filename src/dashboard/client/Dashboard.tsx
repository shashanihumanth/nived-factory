/** The Dashboard tab: the spec and its phase, the board, and below it the agents, GitHub, the comments and the activity. */
import * as React from 'react'
import base from '../../client/view.css'
import type { AgentView, RunView } from '../run.ts'
import { Board, reducedMotion } from './Board.tsx'
import { Face } from './Face.tsx'
import { count } from './format.ts'
import { Icon } from './icons.tsx'
import { Elapsed, useRun } from './live.ts'
import { RichText } from './RichText.tsx'
import css from './style.css'
import { TicketPanel } from './TicketPanel.tsx'

interface Props {
  session: string
  /** Opens the chat of an agent, or of a lead by its id. */
  openChat: (target: AgentView | string) => void
}

export function Dashboard({ session, openChat }: Props) {
  const { run, lost } = useRun(session)
  const [open, setOpen] = React.useState<number | null>(null)
  const root = React.useRef<HTMLDivElement>(null)
  const ticket = run?.tickets.find(({ number }) => number === open)
  return (
    <div className="nived-dashboard" ref={root}>
      <style href="nived-factory-dashboard" precedence="default">{base + css}</style>
      {run === undefined ? <p className="dim" role="status">{lost ? 'dsh does not answer. Trying again.' : 'Reading the run'}</p> : (
        <>
          {ticket !== undefined && (
            <PanelPlace root={root}>
              <TicketPanel session={session} ticket={ticket} tickets={run.tickets} agents={run.agents} onOpen={setOpen} onAgent={openChat} onClose={() => { setOpen(null) }} />
            </PanelPlace>
          )}
          <Spec run={run} session={session} />
          <Alerts run={run} lost={lost} openChat={openChat} />
          {run.tickets.length > 0
            ? <Board tickets={run.tickets} agents={run.agents} onOpen={setOpen} />
            : run.problem === null && <p className="dim">{run.repository === null ? 'Reading the tickets from GitHub' : 'This spec has no tickets on GitHub yet.'}</p>}
          <div className="below">
            <Agents run={run} openChat={openChat} />
            <GitHub run={run} />
            <Comments run={run} />
          </div>
          <Activity run={run} />
        </>
      )}
    </div>
  )
}

/** Holds the panel in the visible part of the tab, above the message box, while the dashboard scrolls. */
function PanelPlace({ root, children }: { root: React.RefObject<HTMLDivElement | null>, children: React.ReactNode }) {
  const [height, setHeight] = React.useState(0)
  React.useLayoutEffect(() => {
    let scroller = root.current!.parentElement!
    while (scroller.parentElement !== null && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    const box = scroller.querySelector('textarea, [contenteditable=true]')?.closest('[data-slot="conversation.composer"]') ?? null
    const measure = () => { setHeight(scroller.clientHeight - (box?.getBoundingClientRect().height ?? 160)) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    if (box !== null) observer.observe(box)
    return () => { observer.disconnect() }
  }, [root])
  return <div className="panel-place" style={{ '--panel': `${height}px` } as React.CSSProperties}>{children}</div>
}

const PHASE_ICONS = { past: 'tick', now: 'dot', next: 'ring', skipped: 'ring' } as const
const PHASE_WORDS = { past: 'done', now: 'in progress', next: 'to do', skipped: 'not needed' }

function Spec({ run, session }: { run: RunView, session: string }) {
  const { spec, tickets, phases, startedAt, endedAt } = run
  const done = tickets.filter(({ column }) => column === 'done').length
  return (
    <section className="spec">
      <div className="top">
        <h2>{spec.title ?? (spec.number === null ? 'Spec' : `Spec #${spec.number}`)}</h2>
        {spec.url !== null && <a href={spec.url} target="_blank" rel="noreferrer">Spec #{spec.number}</a>}
        <span className="end">{tickets.length > 0 && `${done} of ${tickets.length} tickets done`}</span>
        <span className="dim"><Elapsed from={startedAt} to={endedAt} /></span>
      </div>
      {tickets.length > 0 && <div className="bar" aria-hidden="true">{tickets.map(({ number, title, column }) => <i key={number} data-column={column} title={`#${number} ${title}`} />)}</div>}
      <ol className="phases">
        {phases.map(({ name, state }) => <li key={name} data-state={state} aria-current={state === 'now' ? 'step' : undefined}><Icon name={PHASE_ICONS[state]} />{name}<span className="unseen">, {PHASE_WORDS[state]}</span></li>)}
      </ol>
      {run.finishedAt !== null && <Finale run={run} session={session} />}
    </section>
  )
}

/** Between two characters that bow. */
const BOW_STEP = 28

/** Everyone who worked on the spec takes a bow once, and then a summary takes their place. */
function Finale({ run, session }: { run: RunView, session: string }) {
  const { agents, lead, tickets, tokens, reviewRounds, pullRequest, startedAt, finishedAt } = run
  const key = `nived-factory.bow.${session}.${run.spec.number}`
  const [bowing, setBowing] = React.useState(() => !reducedMotion() && localStorage.getItem(key) === null)
  React.useEffect(() => {
    if (!bowing) return undefined
    const timer = setTimeout(() => {
      localStorage.setItem(key, 'done')
      setBowing(false)
    }, 2600 + agents.length * BOW_STEP)
    return () => { clearTimeout(timer) }
  }, [bowing])
  if (bowing) {
    return <div className="finale" aria-hidden="true">{[lead, ...agents].map((agent, i) => <span key={agent.id} style={{ animationDelay: `${i * BOW_STEP}ms` }}><Face agent={{ ...agent, status: 'done' }} size={28} /></span>)}</div>
  }
  return (
    <p className="summary">
      <b>Done in <Elapsed from={startedAt} to={finishedAt} />.</b>{' '}
      {count(tickets.length, 'ticket')}, {count(agents.length, 'agent')}, {count(tokens, 'token')}, {count(reviewRounds, 'review round')}.{' '}
      {pullRequest !== null && <a href={pullRequest.url} target="_blank" rel="noreferrer">Pull request #{pullRequest.number}</a>}
    </p>
  )
}

function Alerts({ run, lost, openChat }: { run: RunView, lost: boolean } & Pick<Props, 'openChat'>) {
  const shown = lost ? [{ title: 'dsh does not answer, so this page may be out of date.', detail: 'It updates again once dsh is back.', session: null, url: null }]
    : run.problem === null ? run.alerts
    : [...run.alerts, { title: run.repository === null ? 'The board, pull request and comments need GitHub.' : 'GitHub does not answer, so the board may be out of date.', detail: run.problem, session: null, url: null }]
  return (
    <div className="alerts" role="status">
      {shown.map(({ title, detail, session, url }) => (
        <div className="alert" key={title}>
          <Icon name="warning" /><span><b>{title}</b> {detail}</span>
          {session !== null && <button type="button" className="main-button" onClick={() => { openChat(run.agents.find(({ id }) => id === session) ?? session) }}>Open chat</button>}
          {url !== null && <a className="main-button" href={url} target="_blank" rel="noreferrer">Open on GitHub</a>}
        </div>
      ))}
    </div>
  )
}

function Agents({ run: { lead, agents }, openChat }: { run: RunView } & Pick<Props, 'openChat'>) {
  const active = agents.filter(({ endedAt }) => endedAt === null)
  const past = agents.filter(({ endedAt }) => endedAt !== null)
  return (
    <section>
      <h3>Agents <span>{active.length} working</span></h3>
      {[lead, ...active].map(agent => (
        <button type="button" className="agent" key={agent.id} onClick={() => { openChat(agent.parent === null ? agent.id : agent) }}>
          <Face agent={agent} size={44} />
          <span><span className="cut"><b>{agent.title}</b> <span className="dim">{agent.model}</span></span><span className="doing">{agent.action}</span></span>
          <span className="figures"><Elapsed from={agent.startedAt} to={agent.endedAt} /><br />{count(agent.tokens, 'token')}</span>
        </button>
      ))}
      {past.length > 0 && (
        <div className="past">
          <p className="dim">{past.length} finished</p>
          {past.map(agent => <button type="button" key={agent.id} title={`${agent.title}: ${agent.action.toLowerCase()}`} aria-label={`${agent.title}, ${agent.action.toLowerCase()}. Open its chat`} onClick={() => { openChat(agent) }}><Face agent={agent} size={20} /></button>)}
        </div>
      )}
    </section>
  )
}

const PULL_REQUEST = { draft: ['Draft', 'accent'], ready: ['Ready', 'accent'], merged: ['Merged', 'ok'], closed: ['Closed', 'warn'] } as const
const BRANCH_TONES: Record<string, string> = { 'Merged': 'ok', 'Building': 'accent', 'Merging': 'accent', 'Branch left': 'warn' }

function GitHub({ run: { repository, pullRequest, branches, reviewRounds } }: { run: RunView }) {
  const row = (key: string, icon: 'branch' | 'merge' | 'review' | 'tick', name: React.ReactNode, state: string, tone: string, url: string | null) => (
    <li key={key} className={state === 'Removed' ? 'dim' : undefined}>
      <Icon name={icon} /><span className="cut">{url === null ? name : <a href={url} target="_blank" rel="noreferrer">{name}</a>}</span><span className={tone}>{state}</span>
    </li>
  )
  const checks = pullRequest?.checks ?? []
  const amount = (state: string) => checks.filter(check => check.state === state).length
  const [ci, tone] = amount('failed') > 0 ? [`${amount('failed')} of ${checks.length} failed`, 'error'] : amount('running') > 0 ? [`${amount('passed')} of ${checks.length} passed`, 'accent'] : ['Passed', 'ok']
  return (
    <section>
      <h3>GitHub {repository !== null && <a href={repository.url} target="_blank" rel="noreferrer">{repository.name}</a>}</h3>
      <ul className="rows scroll" tabIndex={0} aria-label="GitHub">
        {pullRequest !== null && row('pr', 'merge', `Pull request #${pullRequest.number}`, PULL_REQUEST[pullRequest.state][0], PULL_REQUEST[pullRequest.state][1], pullRequest.url)}
        {checks.length > 0 && row('ci', 'tick', 'CI', ci!, tone!, `${pullRequest!.url}/checks`)}
        {reviewRounds > 0 && row('review', 'review', 'Code review', count(reviewRounds, 'round'), 'dim', null)}
        {branches.map(({ name, state, url }) => row(name, 'branch', <code>{name}</code>, state, BRANCH_TONES[state] ?? 'dim', url))}
        {branches.length === 0 && <li className="plain dim">Branches and worktrees appear here when the lead creates them.</li>}
      </ul>
    </section>
  )
}

function Comments({ run: { comments, startedAt } }: { run: RunView }) {
  return (
    <section>
      <h3>Comments {comments.length > 0 && <span>{comments.length}</span>}</h3>
      <div className="scroll" tabIndex={0} role="group" aria-label="Comments">
        {comments.map(({ at, url, author, own, html }) => (
          <Comment key={url} html={html}>
            <span className="dim">{own && /written by an ai agent/i.test(html) ? 'Lead' : author}, {at < startedAt ? new Date(at).toLocaleDateString() : <Elapsed from={startedAt} to={at} />}{at >= startedAt && ' in'}</span>
            <a href={url} target="_blank" rel="noreferrer">Reply on GitHub</a>
          </Comment>
        ))}
        {comments.length === 0 && <p className="dim">The lead comments on the spec after each merged ticket.</p>}
      </div>
    </section>
  )
}

function Comment({ html, children }: { html: string, children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const text = React.useRef<HTMLDivElement>(null)
  const [cut, setCut] = React.useState(false)
  React.useLayoutEffect(() => { setCut(text.current!.scrollHeight > text.current!.clientHeight + 1) }, [html])
  return (
    <article className="comment">
      <header>{children}</header>
      <div className={open ? undefined : 'clamp'} ref={text}><RichText html={html} /></div>
      {(cut || open) && <button type="button" className="link" aria-expanded={open} onClick={() => { setOpen(!open) }}>{open ? 'Show less' : 'Show all'}</button>}
    </article>
  )
}

const EVENT_ICONS = { start: 'start', retry: 'retry', fail: 'cross', merge: 'merge', review: 'review', pass: 'tick' } as const
const EVENT_TONES = { start: 'dim', retry: 'warn', fail: 'error', merge: 'ok', review: 'dim', pass: 'ok' }

function Activity({ run: { events } }: { run: RunView }) {
  const day = (at: number) => new Date(at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })
  const days = Map.groupBy(events, ({ at }) => day(at))
  return (
    <section>
      <h3>Activity</h3>
      <div className="scroll activity" tabIndex={0} role="group" aria-label="Activity">
        {[...days].map(([name, list]) => (
          <React.Fragment key={name}>
            {days.size > 1 && <h4>{name}</h4>}
            <ol>
              {list.map(({ at, kind, text, url }) => (
                <li key={`${at}${text}`}>
                  <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                  <span className={EVENT_TONES[kind]}><Icon name={EVENT_ICONS[kind]} /></span>
                  <span className="cut">{url === null ? text : <a href={url} target="_blank" rel="noreferrer">{text}</a>}</span>
                </li>
              ))}
            </ol>
          </React.Fragment>
        ))}
      </div>
    </section>
  )
}
