/** Reads a spec, its tickets and its pull request from GitHub through the user's own `gh`, and the branches and worktrees from git. */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'
import type { Check, GitHubState, LocalGit } from './run.ts'

const run = promisify(execFile)
const options = (cwd: string) => ({ cwd, timeout: 30_000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, GH_PROMPT_DISABLED: '1' } })

/** Why GitHub could not be read, in words for the user. */
export class GitHubError extends Error {}

async function gh(cwd: string, args: string[]): Promise<any> {
  try {
    return JSON.parse((await run('gh', args, options(cwd))).stdout)
  } catch (error) {
    const { code, stderr } = error as { code?: unknown, stderr?: string }
    // A missing folder gives the same code as a missing program.
    if (!existsSync(cwd)) throw new GitHubError(`The folder ${cwd} no longer exists.`)
    if (code === 'ENOENT') throw new GitHubError('GitHub\'s program `gh` is not installed.')
    throw new GitHubError(stderr?.trim().split('\n')[0]?.replace(/^gh: /, '') || 'GitHub did not answer.')
  }
}

export interface Repository { owner: string, name: string, url: string }

export async function findRepository(cwd: string): Promise<Repository> {
  const { owner, name, url } = await gh(cwd, ['repo', 'view', '--json', 'owner,name,url'])
  return { owner: owner.login, name, url }
}

async function query(cwd: string, { owner, name }: Repository, text: string, numbers: Record<string, number>, strings: Record<string, string> = {}): Promise<any> {
  const { data } = await gh(cwd, [
    'api', 'graphql', '-f', `query=${text}`, '-f', `owner=${owner}`, '-f', `name=${name}`,
    ...Object.entries(numbers).flatMap(([key, value]) => ['-F', `${key}=${value}`]),
    ...Object.entries(strings).flatMap(([key, value]) => ['-f', `${key}=${value}`]),
  ])
  return data.repository
}

// shortcut: 100 tickets, 100 branches and the latest 50 comments, read further pages when a spec outgrows them
const SPEC = `query($owner:String!,$name:String!,$spec:Int!,$head:String!){repository(owner:$owner,name:$name){
  issue(number:$spec){title url state comments(last:50){nodes{createdAt url body bodyHTML viewerDidAuthor author{login}}}
    subIssues(first:100){nodes{number title url closedAt labels(first:20){nodes{name}} blockedBy(first:50){nodes{number state}}}}}
  pullRequests(first:10,headRefName:$head,orderBy:{field:CREATED_AT,direction:DESC}){nodes{number url state isDraft isCrossRepository createdAt mergedAt
    history:commits(last:30){nodes{commit{abbreviatedOid url committedDate statusCheckRollup{state}}}}
    latest:commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{
      ...on CheckRun{name status conclusion detailsUrl} ...on StatusContext{context state targetUrl}}}}}}}}}
  refs(refPrefix:"refs/heads/",first:100){nodes{name}}}}`

const time = (value: string | null): number | null => value === null ? null : Date.parse(value)

const PASSED = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED'])
const RUNNING = new Set(['PENDING', 'EXPECTED'])
const outcome = (state: string): Check['state'] => PASSED.has(state) ? 'passed' : RUNNING.has(state) ? 'running' : 'failed'

/** Converts the answer to `SPEC`. */
export function toState(repository: Repository, data: any): GitHubState {
  const { issue, pullRequests, refs } = data
  if (issue === null) throw new GitHubError('GitHub has no issue with this number.')
  // Anyone can open a pull request from a fork whose branch has the same name.
  const pr = pullRequests.nodes.find((node: any) => !node.isCrossRepository)
  const contexts: any[] = pr?.latest.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []
  // A check that ran again is listed twice, the latest last.
  const checks = new Map<string, Check>(contexts.map((check) => {
    const name: string = check.name ?? check.context
    return [name, { name, url: check.detailsUrl ?? check.targetUrl ?? null, state: check.context !== undefined ? outcome(check.state) : check.status === 'COMPLETED' ? outcome(check.conclusion) : 'running' }]
  }))
  return {
    repository: { name: `${repository.owner}/${repository.name}`, url: repository.url },
    spec: { title: issue.title, url: issue.url, closed: issue.state === 'CLOSED' },
    tickets: issue.subIssues.nodes.map((ticket: any) => ({
      number: ticket.number, title: ticket.title, url: ticket.url, closedAt: time(ticket.closedAt),
      labels: ticket.labels.nodes.map((label: any) => label.name),
      blockedBy: ticket.blockedBy.nodes.map((blocker: any) => ({ number: blocker.number, closed: blocker.state === 'CLOSED' })),
    })),
    comments: issue.comments.nodes.map((comment: any) => ({
      at: Date.parse(comment.createdAt), url: comment.url, author: comment.author?.login ?? 'ghost', own: comment.viewerDidAuthor, html: comment.bodyHTML, text: comment.body,
    })),
    pullRequest: pr === undefined ? null : {
      number: pr.number, url: pr.url, createdAt: Date.parse(pr.createdAt), mergedAt: time(pr.mergedAt),
      state: pr.state === 'MERGED' ? 'merged' : pr.state === 'CLOSED' ? 'closed' : pr.isDraft ? 'draft' : 'ready',
      checks: [...checks.values()],
      commits: pr.history.nodes.map(({ commit }: any) => ({
        id: commit.abbreviatedOid, url: commit.url, at: Date.parse(commit.committedDate),
        state: commit.statusCheckRollup === null ? null : outcome(commit.statusCheckRollup.state),
      })),
    },
    branches: refs.nodes.map((ref: any) => ref.name),
  }
}

export async function readSpec(cwd: string, repository: Repository, spec: number, branch: string): Promise<GitHubState> {
  return toState(repository, await query(cwd, repository, SPEC, { spec }, { head: branch }))
}

export interface TicketDetails {
  criteria: { done: boolean, text: string }[]
  /** The builder's report as GitHub renders it. Its image addresses work for a few minutes. */
  report: string | null
  description: string
}

/** The tick boxes of a text, as plain words. */
export function criteriaOf(markdown: string): TicketDetails['criteria'] {
  const section = /^#+ *Acceptance criteria *$([\s\S]*?)(?=^#+ |(?![\s\S]))/im.exec(markdown)?.[1] ?? ''
  return [...section.matchAll(/^\s*[-*] \[([ x])\] (.+)$/gim)].map(([, box, text]) => ({ done: box !== ' ', text: text!.replace(/\*\*|`/g, '') }))
}

const TICKET = `query($owner:String!,$name:String!,$ticket:Int!){repository(owner:$owner,name:$name){
  issue(number:$ticket){body bodyHTML comments(last:30){nodes{body bodyHTML viewerDidAuthor}}}}}`

/** The builder's report, under the heading that the delivery rules prescribe. Agents post as the user, so nobody else's counts. */
export const reportIn = (comments: any[]): any => comments.findLast(comment => comment.viewerDidAuthor && /^## What changed/m.test(comment.body))

export async function readTicket(cwd: string, repository: Repository, ticket: number): Promise<TicketDetails> {
  const { issue } = await query(cwd, repository, TICKET, { ticket })
  if (issue === null) throw new GitHubError('GitHub has no issue with this number.')
  const report = reportIn(issue.comments.nodes)
  const verified = report === undefined ? [] : criteriaOf(report.body)
  return { criteria: verified.length > 0 ? verified : criteriaOf(issue.body), report: report?.bodyHTML ?? null, description: issue.bodyHTML }
}

/** `isIntegration` tells the integration branch by its name. */
export async function readGit(cwd: string, isIntegration: (branch: string) => boolean): Promise<LocalGit | null> {
  const git = async (...args: string[]) => (await run('git', args, options(cwd))).stdout.split('\n').filter(line => line !== '')
  try {
    const [worktrees, branches, history] = await Promise.all([
      git('worktree', 'list', '--porcelain'),
      git('for-each-ref', '--format=%(refname:short)', 'refs/heads'),
      git('log', '-g', '--branches=ticket-*', '--format=%gD %H'),
    ])
    const commits = Map.groupBy(history, line => line.split('@{')[0]!)
    // Git also lists a branch without work of its own as merged. Such a branch never left the commit it was created from.
    const hasWork = (branch: string) => !branch.startsWith('ticket-') || new Set(commits.get(branch)?.map(line => line.split(' ').at(-1))).size > 1
    const integration = branches.find(isIntegration)
    return {
      worktrees: worktrees.flatMap((line, i) => {
        const branch = /^branch refs\/heads\/(.+)$/.exec(line)?.[1]
        // Each entry has its path, its commit and then its branch.
        return branch === undefined ? [] : [{ path: worktrees[i - 2]!.slice('worktree '.length), branch }]
      }),
      branches,
      merged: integration !== undefined
        ? (await git('for-each-ref', '--format=%(refname:short)', `--merged=refs/heads/${integration}`, 'refs/heads')).filter(hasWork)
        : [],
    }
  } catch {
    // The folder is gone or is not a repository.
    return null
  }
}
