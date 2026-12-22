import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { describe, fold, initial, type Activity } from '../src/dashboard/activity.ts'
import { criteriaOf, findRepository, readGit, reportIn, toState } from '../src/dashboard/github.ts'
import { buildRun, jobOf, type GitHubState, type Member, type RunFacts } from '../src/dashboard/run.ts'
import { ActivityReader, RunWatcher } from '../src/dashboard/watcher.ts'

const events = (...list: [type: string, data: object][]) =>
  list.map(([type, data], i) => ({ type, data, time: i + 1, seq: i }) as unknown as SessionEvent).reduce(fold, initial())
const user = (text: string): [string, object] => ['user/message', { source: { kind: 'user' }, content: [{ type: 'text', text }] }]
const skill: [string, object] = ['user/message', { source: { kind: 'skill-invocation', name: 'implement-spec' }, content: [] }]
const bash = (command: string): [string, object] => ['tool/call', { callId: 'c', name: 'bash', arguments: JSON.stringify({ command }) }]

test('a run gets its spec from the prompt, or from the first issue or branch the lead opens', () => {
  for (const prompt of ['start /implement-spec on issue #5.', '/implement-spec 5', 'https://github.com/a/b/issues/5', '/implement-spec issue 5']) {
    assert.deepEqual(events(user(prompt), skill).runs, [{ spec: 5, at: 2 }], prompt)
  }
  assert.equal(events(user('you can run /implement-spec'), skill, bash('gh issue view 5 --json title')).runs[0]!.spec, 5)
  const branch = events(user('go'), skill, ['plugin:worktree/created', { path: '/w/spec-7-app', branch: 'spec-7-app' }])
  assert.equal(branch.runs[0]!.spec, 7)
  assert.deepEqual(events(user('fix #5')).runs, [])
})

test('an agent waits for exactly as long as its approval or question is open', () => {
  const asked: [string, object] = ['approval/asked', { id: 'a', toolName: 'bash', reason: 'needs Chrome' }]
  assert.deepEqual(events(asked).waiting, { kind: 'approval', id: 'a', reason: 'needs Chrome' })
  assert.equal(events(asked, ['approval/decided', { id: 'other' }]).waiting?.id, 'a')
  assert.equal(events(asked, ['approval/decided', { id: 'a' }]).waiting, null)
  const question: [string, object] = ['tool/call', { callId: 'q', name: 'ask_user_question', arguments: '{}' }]
  assert.equal(events(question).waiting?.kind, 'question')
  assert.equal(events(question, ['tool/result', { message: { toolCallId: 'q' } }]).waiting, null)
})

test('tool calls become short descriptions, also with broken arguments', () => {
  assert.equal(describe('edit', '{"file_path":"/a/b/app.ts"}'), 'Editing app.ts')
  assert.equal(describe('bash', '{"command":"git add . && git push origin x"}'), 'Git: push')
  assert.equal(describe('bash', '{"command":"cargo test"}'), 'Running tests')
  assert.equal(describe('read', '{"file_pa'), 'Reading a file')
})

test('names and labels tell what an agent does', () => {
  const cases: [name: string, label: string, role: string, ticket: number | null, title: string][] = [
    ['ticket-9-worker', 'Implement ticket 9 due dates', 'build', 9, 'Builder of #9'],
    ['ticket-7-retry', 'Retry ticket 7 implementation', 'build', 7, 'Builder of #7'],
    ['merger-8', 'Merge ticket 8 into integration', 'merge', 8, 'Merger of #8'],
    ['merger-fix-1', 'Merge review fixes into integration', 'merge', null, 'Merger of fixes'],
    ['fix-review-2', 'Fix code review round 2 findings', 'fix', null, 'Fixer, round 2'],
    ['fix-18-docs', 'Update repository protection docs', 'fix', 18, 'Fixer of #18'],
    ['design-review-8', 'Design review ticket 8 interface', 'design', 8, 'Design reviewer'],
    ['review-round-2-standards', 'Review round 2 fix standards', 'review', null, 'Standards reviewer'],
    ['explorer', 'Explore the code', 'other', null, 'Explore the code'],
  ]
  for (const [name, label, role, ticket, title] of cases) assert.deepEqual(jobOf(name, label, []), { role, ticket, title }, name)
  assert.equal(jobOf('worker', 'Build it', ['ticket-4-login']).ticket, 4)
})

const activity = (patch: Partial<Activity>): Activity => ({ ...initial(), startedAt: 1, activeAt: 1, ...patch })
const agent = (id: string, label: string, at: number, patch: Partial<Activity>, live = true): Member =>
  ({ id, parent: 'lead', name: id, label, mode: 'continuable', at, live, activity: activity(patch) })
const done = (activeAt: number) => ({ ended: 'completed', activeAt })
const ticket = (number: number, blockers: number[] = [], closedAt: number | null = null) => ({
  number, title: `Ticket ${number}`, url: `https://github.com/a/b/issues/${number}`, labels: ['backend'], closedAt,
  blockedBy: blockers.map(blocker => ({ number: blocker, closed: false })),
})
const github = (patch: Partial<GitHubState>): GitHubState => ({
  repository: { name: 'a/b', url: 'https://github.com/a/b' }, spec: { title: 'App', url: '', closed: false },
  tickets: [], comments: [], pullRequest: null, branches: [], ...patch,
})
const facts = (patch: Partial<RunFacts>): RunFacts => ({
  spec: 5, agents: [], github: null, git: null, problem: null, now: 1_000_000,
  leads: [{ ...agent('lead', 'Lead', 0, { working: true, activeAt: 900_000 }), parent: null }], ...patch,
})
const columns = (run: RunFacts) => Object.fromEntries(buildRun(run).tickets.map(({ number, column }) => [number, column]))
const comment = (text: string, at = 50) => ({ at, url: '', author: 'me', own: true, html: '', text })

test('tickets move from blocked to done by what agents, git and comments show', () => {
  const board = { github: github({ tickets: [ticket(1), ticket(2, [1]), ticket(3, [1])] }) }
  const builder = (patch: Partial<Activity>) => agent('ticket-1', 'Implement ticket 1', 10, patch)
  const merger = (patch: Partial<Activity>) => agent('merger-1', 'Merge ticket 1', 30, patch)
  const merged = { worktrees: [], branches: [], merged: ['ticket-1-a', 'ticket-2-b'] }

  assert.deepEqual(columns(facts(board)), { 1: 'ready', 2: 'blocked', 3: 'blocked' })
  assert.equal(columns(facts({ ...board, agents: [builder({ working: true })] }))[1], 'building')
  assert.equal(columns(facts({ ...board, agents: [builder({ ended: 'aborted' })] }))[1], 'building')
  assert.equal(columns(facts({ ...board, agents: [builder(done(20))] }))[1], 'merging')
  assert.equal(columns(facts({ ...board, agents: [builder(done(20)), merger({ working: true })] }))[1], 'merging')
  // A merger can finish without a merge.
  assert.equal(columns(facts({ ...board, agents: [builder(done(20)), merger(done(40))], git: { ...merged, merged: [] } }))[1], 'merging')
  // The lead can merge without a merger.
  assert.equal(columns(facts({ ...board, agents: [builder(done(20))], git: merged }))[1], 'done')
  // Ticket 2's branch was merged before, and its builder works on it again.
  const after = facts({ ...board, git: merged, agents: [builder(done(20)), merger(done(40)), agent('ticket-2', 'Implement ticket 2', 45, { working: true })] })
  assert.deepEqual(columns(after), { 1: 'done', 2: 'building', 3: 'ready' })
})

test('a reviewer that checks the fixes adds a review round', () => {
  const rounds = (...agents: Member[]) => buildRun(facts({ github: github({}), agents })).reviewRounds
  assert.equal(rounds(), 0)
  assert.equal(rounds(agent('reviewer', 'Review the branch', 10, { ...done(20), turns: 1 })), 1)
  assert.equal(rounds(agent('reviewer', 'Review the branch', 10, { ...done(20), turns: 3 }), agent('ticket-1', 'Implement ticket 1', 1, { turns: 5 })), 3)
  assert.equal(events(['turn/start', {}], ['turn/end', { reason: { kind: 'completed' } }], ['turn/start', {}]).turns, 2)
})

test('spec comments and closed issues count as merged', () => {
  const comments = [comment('> *Written by an AI agent.*\n\n**Tickets #1 and #2 are merged into `spec-5-app`.** Next is #3.')]
  const { tickets } = buildRun(facts({ github: github({ tickets: [ticket(1), ticket(2), ticket(3), ticket(4, [], 70)], comments }) }))
  assert.deepEqual(tickets.map(({ column, mergedAt }) => [column, mergedAt]), [['done', 50], ['done', 50], ['ready', null], ['done', 70]])
})

test('a builder that finds its ticket blocked puts it back', () => {
  const run = facts({ github: github({ tickets: [ticket(1), ticket(2, [1])] }), agents: [agent('ticket-2', 'Implement ticket 2', 10, done(20))] })
  const [, second] = buildRun(run).tickets
  assert.deepEqual([second!.column, second!.tries, second!.startedAt], ['blocked', 0, null])
})

test('agents that work at the same time never share a color', () => {
  const agents = Array.from({ length: 30 }, (_, i) => agent(`a${i}`, `Agent ${i}`, i, i % 3 === 0 ? { working: true } : done(i + 1)))
  const active = buildRun(facts({ agents })).agents.filter(({ status }) => status === 'working')
  assert.equal(new Set(active.map(({ color }) => color)).size, active.length)
})

test('alerts name what needs the user, and stay quiet otherwise', () => {
  const titles = (patch: Partial<RunFacts>) => buildRun(facts({ github: github({}), ...patch })).alerts.map(({ title }) => title)
  const lead = (patch: Partial<Activity>, live = true) => [{ ...agent('lead', 'Lead', 0, patch, live), parent: null }]
  assert.deepEqual(titles({}), [])
  assert.deepEqual(titles({ leads: lead(done(5)) }), ['The lead has stopped.'])
  assert.deepEqual(titles({ leads: lead(done(999_000)) }), [], 'between two turns')
  assert.deepEqual(titles({ leads: lead(done(5)), agents: [agent('x', 'Implement ticket 1', 1, { working: true })] }), [])
  assert.deepEqual(titles({ leads: lead(done(5), false), github: null }), [], 'an old run without GitHub')
  assert.deepEqual(titles({ leads: lead({ working: true, waiting: { kind: 'approval', id: 'a', reason: '' } }) }), ['The lead needs your approval.'])
  // A run that dsh lost in a restart is not waiting for anything.
  assert.deepEqual(titles({ leads: lead({ working: true, waiting: { kind: 'approval', id: 'a', reason: '' } }, false) }), ['The lead has stopped.'])
})

const pullRequest = (patch: object) => ({ number: 9, url: 'u', state: 'draft' as const, createdAt: 60, mergedAt: null, checks: [], commits: [], ...patch })

test('the phase follows the tickets, the reviews and the pull request', () => {
  const now = (patch: Partial<RunFacts>) => buildRun(facts(patch)).phases.find(({ state }) => state === 'now')?.name
  const built = [comment('Ticket #1 is merged')]
  const reviewer = agent('review-spec', 'Review spec', 60, done(70))
  assert.equal(now({ github: github({ tickets: [ticket(1)] }) }), 'Setup')
  assert.equal(now({ github: github({ tickets: [ticket(1)] }), agents: [agent('ticket-1', 'Implement ticket 1', 1, { working: true })] }), 'Tickets')
  assert.equal(now({ github: github({ tickets: [ticket(1)], comments: built }) }), 'Code review')
  assert.equal(now({ github: github({ tickets: [{ ...ticket(1), labels: ['frontend'] }], comments: built }) }), 'Design review')
  const checks = [{ name: 'test', state: 'running' as const, url: null }]
  assert.equal(now({ github: github({ tickets: [ticket(1)], comments: built, pullRequest: pullRequest({ state: 'ready', checks }) }), agents: [reviewer] }), 'CI')
  assert.equal(now({ github: github({ tickets: [ticket(1)], comments: built, pullRequest: pullRequest({ state: 'ready' }) }), agents: [reviewer] }), 'Merge')
  const merged = { github: github({ tickets: [ticket(1)], comments: built, pullRequest: pullRequest({ state: 'merged', mergedAt: 90 }) }) }
  const tree = { worktrees: [{ path: '/w/1', branch: 'ticket-1-a', at: 1 }] }
  const git = { worktrees: [{ path: '/w/1', branch: 'ticket-1-a' }], branches: ['ticket-1-a'], merged: [] }
  assert.equal(now({ ...merged, agents: [agent('ticket-1', 'Implement ticket 1', 1, { ...done(2), ...tree })], git }), 'Clean up')
  assert.equal(now({ ...merged, agents: [agent('ticket-1', 'Implement ticket 1', 1, { ...done(2), ...tree })], git: { ...git, worktrees: [], branches: [] } }), undefined)
})

test('reads the worktrees and merged branches of a real repository', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'dashboard-'))
  try {
    const git = (...args: string[]) => execFileSync('git', ['-C', folder, '-c', 'user.name=a', '-c', 'user.email=a@example.com', ...args], { stdio: 'pipe' })
    git('init', '-b', 'main')
    git('commit', '--allow-empty', '-m', 'start')
    git('worktree', 'add', '-b', 'spec-5-app', join(folder, 'spec'))
    git('worktree', 'add', '--detach', join(folder, 'detached'))
    git('branch', 'ticket-1-a')
    git('checkout', '-b', 'ticket-2-b')
    git('commit', '--allow-empty', '-m', 'more')
    // A builder that gave up leaves ticket 1's branch without a commit. Ticket 3 was built and merged.
    git('worktree', 'add', '-b', 'ticket-3-c', join(folder, 'built'), 'main')
    git('-C', join(folder, 'built'), 'commit', '--allow-empty', '-m', 'built')
    git('-C', join(folder, 'spec'), 'merge', 'ticket-3-c')
    git('worktree', 'remove', join(folder, 'built'))
    const state = await readGit(folder, branch => branch.startsWith('spec-5-'))
    assert.deepEqual(state!.worktrees.map(({ path, branch }) => [basename(path), branch]), [[basename(folder), 'ticket-2-b'], ['spec', 'spec-5-app']])
    assert.deepEqual(state!.merged, ['main', 'spec-5-app', 'ticket-3-c'])
    assert.equal(await readGit(join(folder, 'missing'), () => true), null)
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('reads acceptance criteria only from their section', () => {
  const report = '## What changed\n- [x] not this\n\n## Acceptance criteria\n- [x] **One** works\n- [ ] Two `works`\n\n## Tests\n- [x] nor this'
  assert.deepEqual(criteriaOf(report), [{ done: true, text: 'One works' }, { done: false, text: 'Two works' }])
  assert.deepEqual(criteriaOf('## Acceptance criteria\n\n- [ ] Last'), [{ done: false, text: 'Last' }])
  assert.deepEqual(criteriaOf('nothing'), [])
})

test('converts checks, and keeps the latest result of one that ran twice', () => {
  const contexts = [
    { name: 'test', status: 'COMPLETED', conclusion: 'FAILURE', detailsUrl: 'a' }, { name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS', detailsUrl: 'b' },
    { name: 'lint', status: 'IN_PROGRESS', conclusion: null, detailsUrl: null }, { context: 'deploy', state: 'ERROR', targetUrl: null },
  ]
  const node = {
    number: 9, url: 'u', state: 'OPEN', isDraft: true, createdAt: '2026-01-01T00:00:00Z', mergedAt: null, history: { nodes: [] },
    latest: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: contexts } } } }] },
  }
  const issue = { title: 'App', url: '', state: 'OPEN', comments: { nodes: [] }, subIssues: { nodes: [] } }
  const { pullRequest: pr } = toState({ owner: 'a', name: 'b', url: '' }, { issue, pullRequests: { nodes: [node] }, refs: { nodes: [] } })
  assert.equal(pr!.state, 'draft')
  assert.deepEqual(pr!.checks.map(({ name, state }) => [name, state]), [['test', 'passed'], ['lint', 'running'], ['deploy', 'failed']])
})

test('believes only what the user\'s own account and repository say', () => {
  const text = 'Ticket #1 is merged into `spec-5-app`.'
  const by = (own: boolean) => buildRun(facts({ github: github({ tickets: [ticket(1)], comments: [{ ...comment(text), own }] }) })).tickets[0]!.column
  assert.equal(by(true), 'done')
  assert.equal(by(false), 'ready')
  const report = (viewerDidAuthor: boolean) => ({ viewerDidAuthor, body: '## What changed', bodyHTML: String(viewerDidAuthor) })
  assert.equal(reportIn([report(true), report(false)])!.bodyHTML, 'true')

  const issue = { title: 'App', url: '', state: 'OPEN', comments: { nodes: [] }, subIssues: { nodes: [] } }
  const node = { url: 'u', state: 'OPEN', isDraft: true, createdAt: '2026-01-01T00:00:00Z', mergedAt: null, history: { nodes: [] }, latest: { nodes: [] } }
  const nodes = [{ ...node, number: 10, isCrossRepository: true }, { ...node, number: 9, isCrossRepository: false }]
  assert.equal(toState({ owner: 'a', name: 'b', url: '' }, { issue, pullRequests: { nodes }, refs: { nodes: [] } }).pullRequest!.number, 9)
})

test('says so when the folder of a run is gone', async () => {
  await assert.rejects(findRepository(join(tmpdir(), 'no-such-folder')), /folder .* no longer exists/)
})

test('reads a closed chat again after it did something', async () => {
  let runs = 0
  const reader = new ActivityReader({
    sessions: new Map(),
    sessionQuery: { observeSession: async () => ({ data: null, header: { cwd: '/' }, [Symbol.dispose]() {} }) },
    sessionData: { getState: () => ({ value: activity({ runs: Array.from({ length: runs }, () => ({ spec: 5, at: 1 })) }) }) },
  } as never, {} as never)
  const count = async () => (await reader.read('chat')).activity.runs.length
  assert.equal(await count(), 0)
  runs = 1
  assert.equal(await count(), 0)
  reader.forget('chat')
  assert.equal(await count(), 1)
})

test('reads a chat again some time after it could not be read', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let reads = 0
  const reader = new ActivityReader({
    sessions: new Map(), logger: { warn() {} },
    sessionQuery: { observeSession: async () => {
      if (++reads === 1) throw new Error('too many open files')
      return { data: null, header: { cwd: '/' }, [Symbol.dispose]() {} }
    } },
    sessionData: { getState: () => ({ value: activity({ runs: [{ spec: 5, at: 1 }] }) }) },
  } as never, {} as never)
  const count = async () => (await reader.read('chat')).activity.runs.length
  assert.equal(await count(), 0)
  assert.equal(await count(), 0)
  assert.equal(reads, 1, 'not at every change')
  t.mock.timers.tick(30_000)
  assert.equal(await count(), 1)
})

test('a second spec in the same chat replaces the first at once', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'dashboard-'))
  const { PATH } = process.env
  const answer = (spec: number, mergedAt: string | null) => JSON.stringify({ data: { repository: {
    issue: { title: `Spec ${spec}`, url: 'u', state: 'OPEN', comments: { nodes: [] }, subIssues: { nodes: [
      { number: spec * 10, title: 'Ticket', url: 'u', closedAt: null, labels: { nodes: [] }, blockedBy: { nodes: [] } },
    ] } },
    pullRequests: { nodes: [{ number: 9, url: 'u', state: 'OPEN', isDraft: true, isCrossRepository: false, createdAt: '2026-01-01T00:00:00Z', mergedAt, history: { nodes: [] }, latest: { nodes: [] } }] },
    refs: { nodes: [] },
  } } })
  writeFileSync(join(folder, 'gh'), `#!/bin/sh
case "$*" in
  *"repo view"*) echo '{"owner":{"login":"a"},"name":"b","url":"u"}' ;;
  *spec=5*) echo '${answer(5, '2026-01-02T00:00:00Z')}' ;;
  *spec=6*) echo '${answer(6, null)}' ;;
esac
`, { mode: 0o755 })
  process.env.PATH = `${folder}${delimiter}${PATH}`

  let runs = [{ spec: 5, at: 1 }]
  const reader = { read: async () => ({ activity: activity({ runs, working: true }), cwd: folder, live: true }), leadsOf: async () => ['chat'] }
  const watcher = new RunWatcher('chat', reader as never, () => {})
  const seen: any[] = []
  const viewer = Object.assign(new EventEmitter(), { end() {}, write(text: string) { seen.push({ ...seen.at(-1), ...JSON.parse(text.slice('data: '.length)) }) } })
  const board = async (ticket: number) => {
    const end = Date.now() + 8_000
    while (seen.at(-1)?.tickets[0]?.number !== ticket) {
      assert.ok(Date.now() < end, `ticket ${ticket} never came`)
      await new Promise(resolve => setTimeout(resolve, 20))
    }
  }
  try {
    watcher.add(viewer as never)
    await board(50)
    assert.notEqual(seen.at(-1).finishedAt, null)
    runs = [...runs, { spec: 6, at: 2 }]
    watcher.changed({ id: 'chat' } as never, true)
    await board(60)
    const second = seen.filter(({ spec }) => spec.number === 6)
    assert.ok(second.every(({ finishedAt, tickets }) => finishedAt === null && tickets[0]?.number !== 50), 'nothing of the first spec')
  } finally {
    watcher.stop()
    process.env.PATH = PATH
    rmSync(folder, { recursive: true })
  }
})

/** Loads a module of the browser half with the given stand-in for React, which comes from dsh. */
async function loadClient(file: string, react: object): Promise<any> {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(`../src/dashboard/client/${file}`, import.meta.url))],
    bundle: true, write: false, format: 'iife', globalName: 'client', external: ['react'], jsx: 'transform',
  })
  return new Function('require', `${outputFiles[0]!.text};return client`)(() => react)
}

test('forgets the ticket under the pointer when it leaves the board', async () => {
  const { Board } = await loadClient('Board.tsx', { Component: class {}, createRef: () => ({}) })
  const board = new Board()
  const states: object[] = []
  Object.assign(board, { props: { tickets: [] }, state: { from: 1, lines: [] }, setState: (state: object) => { states.push(state) } })
  board.board.current = { querySelector: () => null }
  board.componentDidUpdate({ tickets: [ticket(1)] }, board.state, new Map())
  assert.deepEqual(states, [{ from: null, lines: [] }])
})

test('connects again after an error answer, until the tab closes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const sources: { readyState: number, onerror: () => void }[] = []
  class Source {
    static CLOSED = 2
    readyState = 0
    constructor() { sources.push(this as never) }
    close() {}
  }
  Object.assign(globalThis, { EventSource: Source })
  t.after(() => { Reflect.deleteProperty(globalThis, 'EventSource') })
  let leave = () => {}
  const { useRun } = await loadClient('live.ts', { useState: () => [undefined, () => {}], useEffect: (effect: () => () => void) => { leave = effect() } })
  useRun('chat')
  const fail = (readyState: number) => {
    Object.assign(sources.at(-1)!, { readyState }).onerror()
    t.mock.timers.tick(3_000)
  }
  fail(0)
  assert.equal(sources.length, 1, 'the browser itself tries again')
  fail(2)
  assert.equal(sources.length, 2)
  sources.at(-1)!.readyState = 2
  sources.at(-1)!.onerror()
  leave()
  t.mock.timers.tick(3_000)
  assert.equal(sources.length, 2)
})

test('drops everything but plain formatting from text that GitHub rendered', async () => {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('../src/dashboard/client/RichText.tsx', import.meta.url))],
    bundle: true, write: false, format: 'iife', globalName: 'rich', external: ['react'], jsx: 'transform',
    // Stands in for React, which comes from dsh: elements become plain data.
    banner: { js: 'const require = () => ({ Fragment: "", useMemo: make => make(), createElement: (tag, { key, ...props } = {}, ...children) => ({ tag, props, children }) });' },
  })
  const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true })
  try {
    const html = `<p onclick="x()" style="position:fixed">a <b>b</b></p><script>x()</script><style>*{}</style><iframe src="https://e.example"></iframe>
      <svg onload="x()"><a href="https://e.example">s</a></svg><img src="x" onerror="x()"><img src="https://e.example/i.png" onerror="x()" alt="i">
      <a href=" javascript:x()">j</a><a href="https://e.example" target="_self">w</a><form action="https://e.example"><input name="p"><button>go</button>f</form>`
    const page = await browser.newPage()
    const tree = await page.evaluate(`${outputFiles[0]!.text};JSON.stringify(rich.RichText({ html: ${JSON.stringify(html).replaceAll('</', '<\\/')} }))`) as string
    const kept: { tag: string, props: object }[] = []
    const visit = (node: any) => {
      if (Array.isArray(node)) node.forEach(visit)
      else if (node?.tag !== undefined) {
        if (node.tag !== '') kept.push({ tag: node.tag, props: node.props })
        visit(node.children)
      }
    }
    visit(JSON.parse(tree))
    const link = { target: '_blank', rel: 'noreferrer' }
    assert.deepEqual(kept, [
      { tag: 'div', props: { className: 'rich' } }, { tag: 'p', props: {} }, { tag: 'b', props: {} },
      { tag: 'img', props: { src: 'https://e.example/i.png', alt: 'i', loading: 'lazy' } },
      { tag: 'a', props: link }, { tag: 'a', props: { href: 'https://e.example', ...link } },
    ])
  } finally {
    await browser.close()
  }
})
