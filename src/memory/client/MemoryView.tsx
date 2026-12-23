/** The Memory tab: the project's memories, the one that is open, and what memory did in this chat. It changes nothing. */
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import * as React from 'react'
import { useStream } from '../../client/stream.ts'
import base from '../../client/view.css'
import { Icon } from '../../dashboard/client/icons.tsx'
import type { ProjectMemory } from '../tab.ts'
import type { TimelineEntry } from '../timeline.ts'
import { ago, moment, summary, withoutPictures } from './format.ts'
import css from './style.css'

type Memory = ProjectMemory['memories'][number]

const GROUPS = [['feedback', 'How to work'], ['project', 'Project'], ['user', 'People'], ['reference', 'References']] as const
const GROUP_NAMES = Object.fromEntries(GROUPS)
const LABELS = { code: { copyLabel: 'Copy', copiedLabel: 'Copied' }, footnotes: 'Footnotes' }
const MINUTE = 60_000

export function MemoryView({ session, timeline }: { session: string, timeline: readonly TimelineEntry[] }) {
  const { data, lost } = useStream<ProjectMemory>(`/nived-factory/memory?session=${encodeURIComponent(session)}`)
  const [query, setQuery] = React.useState('')
  // The whole memory, so that its text stays when it is deleted while someone reads it.
  const [open, setOpen] = React.useState<Memory>()
  /** On a narrow page the open memory takes the place of the list. */
  const [reading, setReading] = React.useState(false)
  const [now, setNow] = React.useState(Date.now)
  const root = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()) }, MINUTE)
    return () => { clearInterval(timer) }
  }, [])
  const memories = data?.memories
  React.useEffect(() => {
    if (memories === undefined) return
    setNow(Date.now())
    setOpen(old => memories.find(({ name }) => name === old?.name) ?? old ?? byGroup(memories)[0]?.list[0])
  }, [memories])

  /** Moves the focus once the page is drawn, because on a narrow page the element that had it is then hidden. */
  const focus = (selector: string) => {
    requestAnimationFrame(() => {
      if (root.current?.contains(document.activeElement) && document.activeElement!.checkVisibility()) return
      root.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
    })
  }
  const show = (memory: Memory) => {
    setOpen(memory)
    setReading(true)
    focus('.reader')
  }

  return (
    // The attribute lets this tab scroll its own parts above dsh's message box.
    <div className="nived-memory" ref={root} data-reading={reading || undefined} data-conversation-composer-overlay="">
      <style href="nived-factory-memory" precedence="default">{base + css}</style>
      {data === undefined || memories === undefined
        ? <p className="dim" role="status">{lost ? 'dsh does not answer, or Memory is switched off in Plugins. Trying again.' : 'Reading the memories'}</p>
        : (
            <>
              {lost && <p className="alert" role="status"><Icon name="warning" />This page may be out of date: dsh does not answer, or Memory is switched off in Plugins.</p>}
              {memories.length === 0 && open === undefined ? <Empty project={data.project} /> : (
                <>
                  <Top data={data} query={query} onQuery={(text) => { setQuery(text); setReading(false) }} />
                  <div className="body">
                    <List memories={memories.filter(memory => matches(memory, query))} searching={query.trim() !== ''} open={open?.name} now={now} onOpen={show} />
                    {open !== undefined && (
                      <Reader memory={open} deleted={!memories.some(({ name }) => name === open.name)} now={now}
                        onBack={() => { setReading(false); focus('[aria-current=true]') }} />
                    )}
                  </div>
                </>
              )}
              {timeline.length > 0 && <Timeline entries={timeline} memories={memories} now={now} onOpen={show} />}
            </>
          )}
    </div>
  )
}

const byGroup = (memories: readonly Memory[]) =>
  GROUPS.map(([type, title]) => ({ title, list: memories.filter(memory => memory.type === type) })).filter(({ list }) => list.length > 0)

function matches({ name, description, body }: Pick<Memory, 'name' | 'description' | 'body'>, query: string): boolean {
  return `${name}\n${description}\n${body}`.toLowerCase().includes(query.trim().toLowerCase())
}

function Empty({ project }: { project: string | null }) {
  return (
    <div className="empty">
      <h2>{project === null ? 'No project memory in this chat' : 'No memories for this project yet'}</h2>
      <p>{project === null
        ? 'Project memory belongs to a folder, and this chat has none.'
        : 'Veda saves what is worth keeping while you work, such as your corrections and decisions. You can also say “remember this”.'}</p>
    </div>
  )
}

function Top({ data: { project, fullness, memories }, query, onQuery }: { data: ProjectMemory, query: string, onQuery: (text: string) => void }) {
  const found = memories.filter(memory => matches(memory, query)).length
  return (
    <>
      <header className="top">
        <h2>Project memory</h2>
        <span className="dim cut">{project}, <span role="status">{query.trim() !== '' && `${found} of `}{memories.length === 1 ? '1 memory' : `${memories.length} memories`}</span></span>
        <input type="search" placeholder="Search memories" aria-label="Search memories" value={query} onChange={(event) => { onQuery(event.target.value) }} />
      </header>
      {fullness !== null && (
        <p className="alert">
          <Icon name="warning" />
          {fullness >= 1
            ? 'Memory is full, so new memories cannot be saved. Ask Veda to merge or delete some.'
            : `Memory is ${Math.floor(fullness * 100)}% full, so the background reviewer only adds to existing memories. Ask Veda to merge or delete some.`}
        </p>
      )}
    </>
  )
}

function List({ memories, searching, open, now, onOpen }: { memories: readonly Memory[], searching: boolean, open: string | undefined, now: number, onOpen: (memory: Memory) => void }) {
  return (
    <nav className="list" aria-label="Memories">
      {memories.length === 0 && <p className="dim">{searching ? 'No memory matches this search.' : 'No memories are left.'}</p>}
      {byGroup(memories).map(({ title, list }) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul>
            {list.map((memory) => {
              const { short, long } = ago(now - memory.changedAt)
              return (
                <li key={memory.name}>
                  <button type="button" className="row" aria-current={memory.name === open} onClick={() => { onOpen(memory) }}>
                    <span>{memory.description || memory.name}</span><time aria-label={`changed ${long}`}>{short}</time>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </nav>
  )
}

function Reader({ memory: { name, type, description, body, changedAt }, deleted, now, onBack }: { memory: Memory, deleted: boolean, now: number, onBack: () => void }) {
  return (
    // The key starts each memory at its top.
    <article className="reader" key={name} tabIndex={0} aria-label={description || name}>
      <button type="button" className="back link" onClick={onBack}>‹ All memories</button>
      <h2>{description || name}</h2>
      <p className="meta">
        <span>{GROUP_NAMES[type]}</span>
        {deleted ? <span className="warn" role="status">Deleted</span> : <span title={new Date(changedAt).toLocaleString('en-GB')}>Changed {ago(now - changedAt).long}</span>}
        <code>{name}</code>
      </p>
      <div className="text"><MarkdownText text={withoutPictures(body)} labels={LABELS} /></div>
    </article>
  )
}

function Timeline({ entries, memories, now, onOpen }: { entries: readonly TimelineEntry[], memories: readonly Memory[], now: number, onOpen: (memory: Memory) => void }) {
  const [expanded, setExpanded] = React.useState(false)
  // The reviewer's changes enter the chat later than they happened.
  const latestFirst = entries.toSorted((a, b) => b.at - a.at)
  return (
    <section className="timeline">
      <button type="button" className="toggle" aria-expanded={expanded} onClick={() => { setExpanded(!expanded) }}>
        <Icon name="chevron" /><b>In this chat</b><span className="dim">{summary(entries)}</span>
      </button>
      {expanded && (
        <ul>
          {latestFirst.map(({ at, action, scope, name, description }, i) => {
            const memory = scope === 'project' ? memories.find(each => each.name === name) : undefined
            const gone = scope === 'project' && memory === undefined && action !== 'deleted'
            return (
              <li key={i}>
                <time className="dim">{moment(at, now)}</time>
                <span className="dim">{action[0]!.toUpperCase() + action.slice(1)}</span>
                {memory !== undefined
                  ? <button type="button" className="cut" onClick={() => { onOpen(memory) }}>{memory.description || name}</button>
                  : <span className="dim cut">{scope === 'user' && 'User memory: '}{description || name}{gone && ' (deleted)'}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
