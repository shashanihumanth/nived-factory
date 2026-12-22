/** Adds a Dashboard tab to chats that run `/implement-spec`: a live board of the tickets, the agents, GitHub and the comments. */
import { EntryTree } from '@deepseek-ai/cordis-plugin-loader'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { activityProjection } from './dashboard/activity.ts'
import { ActivityReader, RunWatcher } from './dashboard/watcher.ts'

export const name = 'nived-factory-dashboard'
export const inject = ['webServer', 'loader', 'sessions', 'sessionData', 'sessionProjections', 'sessionQuery']

const ROUTE = '/nived-factory/dashboard'

/**
 * dsh gives a browser half only to a row named exactly like its package, and shows such a row under the package's title.
 * This row therefore mounts that one itself: the user sees one "Dashboard" with one switch, which turns off both.
 */
class BrowserHalf extends EntryTree {
  override commit(): void {}
}

export async function apply(ctx: Context): Promise<void> {
  const reader = new ActivityReader(ctx, await ctx.sessionProjections.register(activityProjection))
  const watchers = new Map<string, RunWatcher>()

  ctx.on('session/event', (session, event) => {
    reader.forget(session.id)
    if (watchers.size === 0) return
    const lead = event.type === 'user/message' && event.data.source.kind === 'skill-invocation' && event.data.source.name === 'implement-spec'
    for (const watcher of watchers.values()) watcher.changed(session, lead)
  }, { global: true })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: `${ROUTE}/run`,
    async handler(request, response) {
      const id = new URL(request.url!, 'http://localhost').searchParams.get('session') ?? ''
      if ((await reader.read(id)).activity.runs.length === 0) {
        response.writeHead(404).end()
        return
      }
      // Whoever left during the read sends no second "close", and the watcher would follow the run for ever.
      if (response.destroyed) return
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }).flushHeaders()
      let watcher = watchers.get(id)
      if (watcher === undefined) {
        watcher = new RunWatcher(id, reader, () => { watchers.delete(id) })
        watchers.set(id, watcher)
      }
      watcher.add(response)
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: `${ROUTE}/ticket`,
    async handler(request, response) {
      const { searchParams } = new URL(request.url!, 'http://localhost')
      const answer = (status: number, body: object) => {
        response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body))
      }
      try {
        const details = await watchers.get(searchParams.get('session') ?? '')?.ticket(Number(searchParams.get('number')))
        if (details === undefined) answer(404, { problem: 'This ticket is not on the board.' })
        else answer(200, details)
      } catch (error) {
        answer(502, { problem: (error as Error).message })
      }
    },
  }))
  ctx.effect(() => () => { for (const watcher of [...watchers.values()]) watcher.stop() })

  const browserHalf = new BrowserHalf(ctx)
  ctx.effect(() => () => { browserHalf.root.stop() })
  await browserHalf.create({ name: 'nived-factory' })
}
