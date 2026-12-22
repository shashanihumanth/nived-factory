/** Turns what the agents, git and GitHub show into everything the dashboard displays. Agents never report a status themselves. */
import type { Activity } from './activity.ts'

export type Column = 'blocked' | 'ready' | 'building' | 'merging' | 'done'
type Role = 'lead' | 'build' | 'merge' | 'fix' | 'review' | 'design' | 'other'

export interface AgentView {
  id: string
  /** The chat that started it. Null for a lead. */
  parent: string | null
  mode: string
  title: string
  role: Role
  ticket: number | null
  status: 'working' | 'waiting' | 'done' | 'failed'
  action: string
  startedAt: number
  endedAt: number | null
  model: string | null
  tokens: number
  /** Position in the order of start, which picks the character's movement. -1 for the lead. */
  index: number
  color: number
}

export interface TicketView {
  number: number
  title: string
  url: string
  labels: string[]
  /** Blockers on the board. */
  blockedBy: number[]
  /** Blockers that hold it up now, on the board or not. */
  waitsFor: number[]
  column: Column
  /** How many builders it has had. */
  tries: number
  failed: boolean
  agent: string | null
  startedAt: number | null
  mergedAt: number | null
}

export interface Check { name: string, state: 'passed' | 'failed' | 'running', url: string | null }

/** What the reader in `github.ts` returns. */
export interface GitHubState {
  repository: { name: string, url: string }
  spec: { title: string, url: string, closed: boolean }
  tickets: { number: number, title: string, url: string, labels: string[], closedAt: number | null, blockedBy: { number: number, closed: boolean }[] }[]
  /** `own` marks those of the user's account, which agents use too. */
  comments: { at: number, url: string, author: string, own: boolean, html: string, text: string }[]
  pullRequest: {
    number: number, url: string, state: 'draft' | 'ready' | 'merged' | 'closed', createdAt: number, mergedAt: number | null
    checks: Check[]
    commits: { id: string, url: string, at: number, state: 'passed' | 'failed' | 'running' | null }[]
  } | null
  /** Branch names on GitHub. */
  branches: string[]
}

/** The user's own copy of the repository. */
export interface LocalGit {
  /** Worktrees that exist now. */
  worktrees: { path: string, branch: string }[]
  branches: string[]
  /** Branches whose commits are all in the integration branch, without ticket branches that have none of their own. */
  merged: string[]
}

export interface Member { id: string, parent: string | null, name: string, label: string, mode: string, at: number, live: boolean, activity: Activity }

export interface RunFacts {
  spec: number | null
  /** The chats that ran `/implement-spec` on this spec, oldest first. */
  leads: Member[]
  agents: Member[]
  github: GitHubState | null
  git: LocalGit | null
  /** Why there is nothing from GitHub. */
  problem: string | null
  now: number
}

type PhaseState = 'past' | 'now' | 'next' | 'skipped'

export interface RunView {
  spec: { number: number | null, title: string | null, url: string | null }
  repository: { name: string, url: string } | null
  problem: string | null
  startedAt: number
  /** The merge of the pull request. */
  finishedAt: number | null
  /** When the clock stops: the merge, or the last sign of life of a run that nobody works on. */
  endedAt: number | null
  lead: AgentView
  agents: AgentView[]
  tickets: TicketView[]
  phases: { name: string, state: PhaseState }[]
  alerts: { title: string, detail: string, session: string | null, url: string | null }[]
  branches: { name: string, url: string | null, state: string, removed: boolean }[]
  pullRequest: { number: number, url: string, state: 'draft' | 'ready' | 'merged' | 'closed', checks: Check[] } | null
  comments: { at: number, url: string, author: string, own: boolean, html: string }[]
  events: { at: number, kind: 'start' | 'retry' | 'fail' | 'merge' | 'review' | 'pass', text: string, url: string | null }[]
  reviewRounds: number
  tokens: number
}

export const COLORS = 12
/** Between two turns the lead looks stopped for a moment, so wait before saying so. */
const STOPPED_AFTER = 10_000

/** Reads an agent's job from the name and label its lead gave it. */
export function jobOf(name: string, label: string, branches: readonly string[]): { role: Role, ticket: number | null, title: string } {
  const both = `${name} ${label}`
  // Numbers in names such as "fix-review-1" and "merger-fix-1" count rounds, not tickets.
  const named = /review|round/i.test(both) ? null : /(?:^|-)(?:ticket|merger?|fix)-(\d+)(?:-|$)/i.exec(name)
  const found = /\bticket[\s#-]*(\d+)/i.exec(label) ?? named
    ?? branches.map(branch => /^ticket-(\d+)-/.exec(branch)).find(match => match !== null)
  const ticket = found ? Number(found[1]) : null
  const round = /\bround[\s-]*(\d+)/i.exec(both)?.[1] ?? /review-(\d+)$/.exec(name)?.[1]
  const on = ticket === null ? '' : ` of #${ticket}`
  if (/^merge/i.test(name) || /^merg/i.test(label)) return { role: 'merge', ticket, title: ticket === null ? 'Merger of fixes' : `Merger${on}` }
  if (/^fix/i.test(name) || /^fix/i.test(label)) return { role: 'fix', ticket, title: ticket === null && round !== undefined ? `Fixer, round ${round}` : `Fixer${on}` }
  if (/design.?review/i.test(both)) return { role: 'design', ticket, title: 'Design reviewer' }
  if (/review/i.test(both)) return { role: 'review', ticket: null, title: /standard/i.test(both) ? 'Standards reviewer' : /spec/i.test(both) ? 'Spec reviewer' : 'Reviewer' }
  if (ticket !== null) return { role: 'build', ticket, title: `Builder${on}` }
  return { role: 'other', ticket: null, title: label || name || 'Agent' }
}

function statusOf({ activity, live }: Member): AgentView['status'] {
  if (live && activity.waiting !== null) return 'waiting'
  if (live && (activity.working || activity.startedAt === null)) return 'working'
  return activity.ended === 'completed' ? 'done' : 'failed'
}

function agentView(member: Member, index: number): AgentView {
  const { activity } = member
  const status = statusOf(member)
  const active = status === 'working' || status === 'waiting'
  const job = member.parent === null
    ? { role: 'lead' as const, ticket: null, title: 'Lead' }
    : jobOf(member.name, member.label, activity.worktrees.map(({ branch }) => branch))
  return {
    id: member.id, parent: member.parent, mode: member.mode, ...job, status,
    action: status === 'waiting' ? 'Waiting for you' : active ? activity.action ?? 'Starting' : status === 'done' ? 'Finished' : 'Stopped',
    startedAt: member.at, endedAt: active ? null : activity.activeAt ?? member.at, model: activity.model, tokens: activity.tokens, index, color: 0,
  }
}

/** Gives each agent the first color that no other agent wears at the same time. */
function dress(agents: AgentView[]): void {
  agents.forEach((agent, i) => {
    const taken = new Set(agents.slice(0, i).filter(other => (other.endedAt ?? Infinity) > agent.startedAt).map(({ color }) => color))
    agent.color = i % COLORS
    while (taken.has(agent.color) && taken.size < COLORS) agent.color = (agent.color + 1) % COLORS
  })
}

/** The tickets that a comment such as "**Tickets #10 and #19 are merged into …**" is about, with its time. */
function mergesIn(comments: GitHubState['comments']): Map<number, number> {
  const merged = new Map<number, number>()
  for (const { text, at, own } of comments) {
    // Anyone may comment on a public issue.
    if (!own) continue
    const subject = /^\W*Tickets?\b([^\n]*?)\b(?:is|are) (?:now )?merged\b/im.exec(text)?.[1] ?? ''
    for (const [, number] of subject.matchAll(/#(\d+)/g)) merged.set(Number(number), Math.min(at, merged.get(Number(number)) ?? Infinity))
  }
  return merged
}

function ticketViews(github: GitHubState, git: LocalGit | null, agents: AgentView[]): TicketView[] {
  const commented = mergesIn(github.comments)
  const inIntegration = new Set((git?.merged ?? []).flatMap(branch => /^ticket-(\d+)-/.exec(branch)?.[1] ?? []).map(Number))
  const of = (ticket: number, role: Role) => agents.filter(agent => agent.ticket === ticket && agent.role === role)
  const active = (agent: AgentView) => agent.endedAt === null

  const mergedAt = new Map<number, number>()
  for (const { number, closedAt } of github.tickets) {
    const workers = [...of(number, 'build'), ...of(number, 'merge')]
    const finished = workers.filter(({ status }) => status === 'done').at(-1)
    // A branch can be merged once and then get more work, so an active worker keeps its ticket open.
    const byGit = finished !== undefined && inIntegration.has(number) && !workers.some(active) ? finished.endedAt : null
    const at = commented.get(number) ?? byGit ?? closedAt
    if (at !== null) mergedAt.set(number, at)
  }

  const onBoard = new Set(github.tickets.map(({ number }) => number))
  return github.tickets.map(({ number, title, url, labels, blockedBy }) => {
    const builders = of(number, 'build')
    const builder = builders.at(-1)
    const merger = of(number, 'merge').findLast(active)
    // An agent sent to a ticket whose blockers are still open reports back at once. That is no attempt.
    const attempts = builders.filter(({ endedAt }) => endedAt === null || !blockedBy.some(blocker => onBoard.has(blocker.number) && (mergedAt.get(blocker.number) ?? Infinity) > endedAt))
    const waitsFor = blockedBy.filter(blocker => onBoard.has(blocker.number) ? !mergedAt.has(blocker.number) : !blocker.closed).map(blocker => blocker.number)
    const column: Column = mergedAt.has(number) ? 'done'
      : merger !== undefined ? 'merging'
        : builder?.endedAt === null || builder?.status === 'failed' ? 'building'
          : waitsFor.length > 0 ? 'blocked'
            : builder === undefined ? 'ready' : 'merging'
    return {
      number, title, url, labels, blockedBy: blockedBy.map(blocker => blocker.number).filter(blocker => onBoard.has(blocker)), waitsFor, column,
      tries: attempts.length, failed: column === 'building' && builder?.status === 'failed',
      agent: column === 'merging' ? merger?.id ?? null : column === 'building' && builder?.endedAt === null ? builder.id : null,
      startedAt: attempts[0]?.startedAt ?? null, mergedAt: mergedAt.get(number) ?? null,
    }
  })
}

export function buildRun(facts: RunFacts): RunView {
  const { github, git, now } = facts
  const agents = facts.agents.toSorted((a, b) => a.at - b.at).map(agentView)
  dress(agents)
  const latest = facts.leads.reduce((a, b) => (b.activity.activeAt ?? 0) >= (a.activity.activeAt ?? 0) ? b : a)
  const startedAt = facts.leads[0]!.at
  const lead = { ...agentView(latest, -1), startedAt }
  const busy = agents.filter(({ endedAt }) => endedAt === null)
  const tickets = github === null ? [] : ticketViews(github, git, agents)
  const pr = github?.pullRequest ?? null
  const finishedAt = pr?.mergedAt ?? null
  if (busy.length > 0 && lead.status !== 'waiting') {
    lead.status = 'waiting'
    lead.action = `Watching ${busy.length} ${busy.length === 1 ? 'agent' : 'agents'}`
    lead.endedAt = null
  }

  const idle = lead.endedAt !== null && busy.length === 0
  const endedAt = finishedAt ?? (idle ? Math.max(lead.endedAt!, ...agents.map(agent => agent.endedAt!)) : null)

  const reviewers = new Set(agents.filter(({ role }) => role === 'review').map(({ id }) => id))
  // Each group has one reviewer of each kind, so the nth of a kind belongs to group n.
  const rounds: AgentView[][] = []
  const seen = new Map<string, number>()
  for (const reviewer of agents.filter(({ role }) => role === 'review')) {
    const round = seen.get(reviewer.title) ?? 0
    seen.set(reviewer.title, round + 1);
    (rounds[round] ??= []).push(reviewer)
  }

  // The logs know what was removed since, and git knows worktrees that an agent added with a plain command.
  const unlogged = (git?.worktrees ?? []).filter(({ branch }) =>
    branch.startsWith(`spec-${facts.spec}-`) || tickets.some(({ number }) => branch.startsWith(`ticket-${number}-`)))
  const worktrees = [...unlogged.map(tree => ({ ...tree, at: startedAt })), ...[...facts.leads, ...facts.agents].flatMap(({ activity }) => activity.worktrees)]
  const branches = [...new Map(worktrees.map(tree => [tree.branch, tree])).values()].toSorted((a, b) => b.at - a.at).map(({ branch, path }) => {
    const hasFolder = git === null || git.worktrees.some(tree => tree.path === path)
    const onGitHub = github?.branches.includes(branch) ?? false
    const hasBranch = git === null || git.branches.includes(branch) || onGitHub
    const ticket = tickets.find(({ number }) => branch.startsWith(`ticket-${number}-`))
    const names = { blocked: 'Paused', ready: 'Paused', building: 'Building', merging: 'Merging', done: 'Merged' }
    const state = git === null ? 'Unknown' : !hasFolder && !hasBranch ? 'Removed' : !hasFolder ? 'Branch left' : /^spec-\d+-/.test(branch) ? 'Integration' : ticket ? names[ticket.column] : 'Open'
    return { name: branch, url: onGitHub ? `${github!.repository.url}/tree/${branch.split('/').map(encodeURIComponent).join('/')}` : null, state, removed: !hasFolder && !hasBranch }
  })
  branches.sort((a, b) => Number(b.state === 'Integration') - Number(a.state === 'Integration'))

  return {
    spec: { number: facts.spec, title: github?.spec.title ?? null, url: github?.spec.url ?? null },
    repository: github?.repository ?? null,
    problem: facts.problem,
    startedAt, finishedAt, endedAt, lead, agents, tickets,
    phases: phasesOf(facts, agents, tickets, branches),
    alerts: alertsOf(),
    branches,
    pullRequest: pr && { number: pr.number, url: pr.url, state: pr.state, checks: pr.checks },
    comments: (github?.comments ?? []).map(({ text: _, ...comment }) => comment).toSorted((a, b) => b.at - a.at),
    events: eventsOf(facts, agents, tickets, rounds),
    // A reviewer that gets the fixes reads them in a turn of its own.
    reviewRounds: Math.max(rounds.length, ...facts.agents.filter(({ id }) => reviewers.has(id)).map(({ activity }) => activity.turns)),
    tokens: [...facts.leads, ...facts.agents].reduce((sum, { activity }) => sum + activity.tokens, 0),
  }

  function alertsOf(): RunView['alerts'] {
    const alerts: RunView['alerts'] = []
    for (const member of [latest, ...facts.agents]) {
      const { waiting } = member.activity
      if (!member.live || waiting === null) continue
      const who = member === latest ? 'The lead' : agents.find(({ id }) => id === member.id)!.title
      alerts.push({
        title: waiting.kind === 'approval' ? `${who} needs your approval.` : `${who} has a question for you.`,
        detail: waiting.reason, session: member.id, url: null,
      })
    }
    // Without GitHub, only a chat that is open now can be told from one that finished long ago.
    const known = github !== null || latest.live
    const quiet = now - (latest.activity.activeAt ?? 0) > STOPPED_AFTER
    if (finishedAt === null && github?.spec.closed !== true && known && quiet && busy.length === 0 && (lead.status === 'done' || lead.status === 'failed')) {
      const unmerged = tickets.filter(({ column }) => column === 'merging').map(({ number }) => `#${number}`)
      const built = unmerged.length === 0 ? '' : `${unmerged.join(', ')} ${unmerged.length === 1 ? 'is' : 'are'} built but not merged. `
      alerts.push({ title: 'The lead has stopped.', detail: `${built}Send a message in the chat to continue.`, session: latest.id, url: null })
    }
    const failing = pr?.checks.filter(({ state }) => state === 'failed') ?? []
    if (finishedAt === null && failing.length > 0) {
      alerts.push({ title: 'CI failed.', detail: failing.map(({ name }) => name).join(', '), session: null, url: failing[0]!.url ?? pr!.url })
    }
    return alerts
  }
}

function phasesOf({ github, git }: RunFacts, agents: AgentView[], tickets: TicketView[], branches: RunView['branches']): RunView['phases'] {
  if (github === null) return []
  const pr = github.pullRequest
  const merged = pr?.mergedAt != null
  const built = tickets.length > 0 && tickets.every(({ column }) => column === 'done')
  const reviewed = pr?.state === 'ready' || merged
  const reviewing = agents.some(({ role }) => role === 'review')
  const noChecks = pr !== null && pr.checks.length === 0
  const steps: [name: string, done: boolean, skipped?: boolean][] = [
    ['Setup', merged || agents.length > 0 || tickets.some(({ column }) => column === 'done')],
    ['Tickets', merged || built],
    ['Design review', merged || reviewing, !tickets.some(({ labels }) => labels.includes('frontend'))],
    ['Code review', reviewed],
    [noChecks && reviewed ? 'No CI in this repository' : 'CI', merged || (reviewed && pr!.checks.every(({ state }) => state === 'passed')), noChecks && reviewed],
    ['Merge', merged],
    ['Clean up', merged && git !== null && branches.every(({ removed }) => removed)],
  ]
  const current = steps.findIndex(([, done, skipped]) => !done && !skipped)
  return steps.map(([name, , skipped], i) => ({
    name, state: skipped ? 'skipped' : current === -1 || i < current ? 'past' : i === current ? 'now' : 'next',
  }))
}

function eventsOf({ leads, github }: RunFacts, agents: AgentView[], tickets: TicketView[], rounds: AgentView[][]): RunView['events'] {
  const events: RunView['events'] = []
  const add = (at: number | null, kind: RunView['events'][number]['kind'], text: string, url: string | null = null) => {
    if (at !== null) events.push({ at, kind, text, url })
  }
  leads.forEach(({ at }, i) => { add(at, i === 0 ? 'start' : 'retry', i === 0 ? 'The run started' : 'The run continued in a new chat') })
  const started = new Set<number>()
  for (const { role, ticket, startedAt, endedAt, status, title } of agents) {
    if (role === 'build' && ticket !== null) {
      const again = started.has(ticket)
      add(startedAt, again ? 'retry' : 'start', `#${ticket} ${again ? 'started again' : 'started'}`)
      started.add(ticket)
    }
    if (role === 'fix') add(startedAt, 'start', `${title} started`)
    if (role === 'design' && status === 'done') add(endedAt, 'review', 'Design review finished')
    if (status === 'failed') add(endedAt, 'fail', `${title} stopped early`)
  }
  for (const { number, title, url, mergedAt } of tickets) add(mergedAt, 'merge', `#${number} merged: ${title}`, url)
  rounds.forEach((round, i) => {
    add(round[0]!.startedAt, 'review', `Code review ${i + 1} started`)
    if (round.every(({ endedAt }) => endedAt !== null)) add(Math.max(...round.map(({ endedAt }) => endedAt!)), 'review', `Code review ${i + 1} finished`)
  })
  const pr = github?.pullRequest
  if (pr) {
    add(pr.createdAt, 'start', `Pull request #${pr.number} opened`, pr.url)
    for (const { id, url, at, state } of pr.commits) {
      if (state === 'passed') add(at, 'pass', `CI passed on ${id}`, url)
      if (state === 'failed') add(at, 'fail', `CI failed on ${id}`, url)
    }
    add(pr.mergedAt, 'merge', `Pull request #${pr.number} merged`, pr.url)
  }
  return events.sort((a, b) => b.at - a.at)
}
