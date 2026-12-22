/** Follows one spec run for as long as someone looks at it, and sends them each change. */
import type { ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { Session, SessionId } from '@deepseek-ai/dsh-session'
import type { ProjectionHandle } from '@deepseek-ai/dsh-session-projection'
import type {} from '@deepseek-ai/dsh-session-query'
import { initial, type Activity } from './activity.ts'
import { findRepository, readGit, readSpec, readTicket, type Repository, type TicketDetails } from './github.ts'
import { buildRun, type GitHubState, type LocalGit, type Member, type RunView } from './run.ts'

const POLL = 15_000
/** After the merge only the clean-up is left, so ask GitHub less often. */
const POLL_FINISHED = 120_000
/** An agent that finishes has just merged or posted something. */
const POLL_AFTER_AGENT = 2_000
/** How long a chat that could not be read counts as empty, so that a damaged one is not read again at every change. */
const READ_AGAIN = 30_000
/** Agents write many events a second. */
const SETTLE = 400

/** Reads what sessions did, and remembers those that are no longer open. */
export class ActivityReader {
  private readonly closed = new Map<string, Promise<{ activity: Activity, cwd: string }>>()

  private readonly ctx: Context
  private readonly projection: ProjectionHandle<Activity>

  constructor(ctx: Context, projection: ProjectionHandle<Activity>) {
    this.ctx = ctx
    this.projection = projection
  }

  async read(id: string): Promise<{ activity: Activity, cwd: string, live: boolean }> {
    const session = this.ctx.sessions.get(id as SessionId)
    if (session !== undefined) {
      return { activity: this.projection.stateOf(session), cwd: session.header.cwd ?? '', live: true }
    }
    let known = this.closed.get(id)
    if (known === undefined) {
      known = this.load(id)
      this.closed.set(id, known)
    }
    return { ...await known, live: false }
  }

  /** Call it when a session does something, because what was read of it before is then old. */
  forget(id: string): void {
    this.closed.delete(id)
  }

  private async load(id: string): Promise<{ activity: Activity, cwd: string }> {
    try {
      using observation = await this.ctx.sessionQuery.observeSession(id as SessionId, { projectionMode: 'none' })
      const state = this.ctx.sessionData.getState(observation.data, 'nived-factory-spec-run')
      return { activity: (state?.value as Activity | undefined) ?? initial(), cwd: observation.header.cwd ?? '' }
    } catch (error) {
      // One damaged or deleted log must not hide the rest of the run.
      this.ctx.logger.warn(error)
      setTimeout(() => { this.forget(id) }, READ_AGAIN).unref()
      return { activity: initial(), cwd: '' }
    }
  }

  /** The other chats of this folder that worked on the same spec, such as the one a run was continued from. */
  async leadsOf(id: string, cwd: string, spec: number): Promise<string[]> {
    const records = await this.ctx.sessionQuery.listSessions()
    const chats = records.filter(({ header }) => header.cwd === cwd && header.origin !== 'subagent')
    const found = await Promise.all(chats.map(async ({ header }) =>
      header.id === id || (await this.read(header.id)).activity.runs.some(run => run.spec === spec) ? [header.id as string] : []))
    return found.flat()
  }
}

export class RunWatcher {
  private readonly viewers = new Set<ServerResponse>()
  private readonly sent = new Map<string, string>()
  private leads: string[] = []
  private members = new Set<string>()
  private repository: Repository | undefined
  private github: GitHubState | null = null
  private git: LocalGit | null = null
  private problem: string | null = null
  private view: RunView | undefined
  private spec: number | null = null
  private cwd = ''
  private settleTimer: NodeJS.Timeout | undefined
  private pollTimer: NodeJS.Timeout | undefined
  private work: Promise<void> = Promise.resolve()

  private readonly session: string
  private readonly reader: ActivityReader
  private readonly onEmpty: () => void

  constructor(session: string, reader: ActivityReader, onEmpty: () => void) {
    this.session = session
    this.reader = reader
    this.onEmpty = onEmpty
  }

  add(viewer: ServerResponse): void {
    this.viewers.add(viewer)
    if (this.sent.size > 0) viewer.write(message(this.sent))
    if (this.viewers.size === 1) this.start()
    viewer.on('close', () => {
      this.viewers.delete(viewer)
      if (this.viewers.size === 0) this.stop()
    })
  }

  stop(): void {
    clearTimeout(this.settleTimer)
    clearTimeout(this.pollTimer)
    for (const viewer of this.viewers) viewer.end()
    this.viewers.clear()
    this.onEmpty()
  }

  /** Tells the watcher that a session did something. `lead` means a chat started this skill. */
  changed(session: Session, lead: boolean): void {
    if (!lead && !this.members.has(session.id)) return
    if (lead) this.leads = []
    this.settleTimer ??= setTimeout(() => {
      this.settleTimer = undefined
      this.enqueue(() => this.refresh())
    }, SETTLE)
  }

  async ticket(number: number): Promise<TicketDetails | undefined> {
    if (this.repository === undefined || !this.view?.tickets.some(ticket => ticket.number === number)) return undefined
    return readTicket(this.cwd, this.repository, number)
  }

  private start(): void {
    // The agents show at once, and GitHub's part follows.
    this.enqueue(() => this.refresh())
    this.poll()
  }

  private poll(): void {
    clearTimeout(this.pollTimer)
    this.enqueue(async () => {
      await this.readOutside()
      await this.refresh()
    }).finally(() => {
      if (this.viewers.size === 0) return
      this.pollTimer = setTimeout(() => { this.poll() }, this.view?.finishedAt == null ? POLL : POLL_FINISHED)
    })
  }

  /** Runs one step after the other, so that an older reading never replaces a newer one. */
  private enqueue(step: () => Promise<void>): Promise<void> {
    this.work = this.work.then(step).catch((error: unknown) => { this.problem = String(error) })
    return this.work
  }

  private async readOutside(): Promise<void> {
    const integration = (name: string) => name.startsWith(`spec-${this.spec}-`)
    const recorded = this.view?.branches.find(({ name }) => integration(name))?.name
    this.git = await readGit(this.cwd, integration)
    const branch = recorded ?? this.git?.branches.find(integration)
    if (this.spec === null) return
    try {
      this.repository ??= await findRepository(this.cwd)
      this.github = await readSpec(this.cwd, this.repository, this.spec, branch ?? '')
      this.problem = null
    } catch (error) {
      // Keep the last good answer on screen, and say why it is old.
      this.problem = (error as Error).message
    }
  }

  private async refresh(): Promise<void> {
    const own = await this.reader.read(this.session)
    this.cwd = own.cwd
    const spec = own.activity.runs.at(-1)?.spec ?? null
    if (spec !== this.spec || this.leads.length === 0) {
      if (spec !== this.spec && this.view !== undefined) {
        // What GitHub said is about the spec before.
        this.github = null
        this.poll()
      }
      this.spec = spec
      this.leads = spec === null ? [this.session] : await this.reader.leadsOf(this.session, own.cwd, spec)
    }

    const leads: Member[] = []
    const agents = new Map<string, Member>()
    for (const id of this.leads) {
      const { activity, live } = await this.reader.read(id)
      const runs = activity.runs.map((run, i) => ({ ...run, until: activity.runs[i + 1]?.at ?? Infinity })).filter(run => run.spec === spec)
      if (runs.length === 0) continue
      leads.push({ id, parent: null, name: 'lead', label: 'Lead', mode: '', at: runs[0]!.at, live, activity })
      await this.collect(id, activity.children.filter(({ at }) => runs.some(run => at >= run.at && at < run.until)), agents)
    }
    if (leads.length === 0) return
    leads.sort((a, b) => a.at - b.at)
    this.members = new Set([...leads.map(({ id }) => id), ...agents.keys()])
    const finished = this.view?.agents.filter(({ endedAt }) => endedAt !== null).length
    this.view = buildRun({ spec, leads, agents: [...agents.values()], github: this.github, git: this.git, problem: this.problem, now: Date.now() })
    this.send(this.view)
    if (finished !== undefined && this.view.agents.filter(({ endedAt }) => endedAt !== null).length > finished) {
      clearTimeout(this.pollTimer)
      this.pollTimer = setTimeout(() => { this.poll() }, POLL_AFTER_AGENT)
    }
  }

  private async collect(parent: string, children: Activity['children'], into: Map<string, Member>): Promise<void> {
    await Promise.all(children.map(async ({ id, name, label, mode, at }) => {
      if (into.has(id)) return
      const { activity, live } = await this.reader.read(id)
      into.set(id, { id, parent, name, label, mode, at, live, activity })
      await this.collect(id, activity.children, into)
    }))
  }

  /** Sends only the parts that changed. */
  private send(view: RunView): void {
    const changes = new Map<string, string>()
    for (const [key, value] of Object.entries(view)) {
      const json = JSON.stringify(value)
      if (this.sent.get(key) === json) continue
      this.sent.set(key, json)
      changes.set(key, json)
    }
    if (changes.size > 0) for (const viewer of this.viewers) viewer.write(message(changes))
  }
}

const message = (parts: ReadonlyMap<string, string>) => `data: {${[...parts].map(([key, json]) => `"${key}":${json}`).join(',')}}\n\n`
