/** The host part of the Memory tab: sends the memories of a chat's project to the browser, at once and after every change. */
import { basename } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-session-query'
import { mountBrowserHalf } from '../browser-half.ts'
import { NEARLY_FULL, type Memory, type MemoryStore } from './store.ts'
import { timelineProjection } from './timeline.ts'

export interface ProjectMemory {
  /** The name of the project's folder. Null in a chat without a folder, which has no project memory. */
  project: string | null
  /** From 0 to 1, and null while there is plenty of room. */
  fullness: number | null
  memories: (Omit<Memory, 'scope'> & { changedAt: number })[]
}

export function projectMemory(store: MemoryStore, cwd: string | undefined): ProjectMemory {
  const fullness = store.fullness('project', cwd)
  return {
    project: cwd === undefined ? null : basename(store.project(cwd)),
    fullness: fullness >= NEARLY_FULL ? fullness : null,
    memories: store.list('project', cwd)
      .map(({ scope, ...memory }) => ({ ...memory, changedAt: store.changedAt(scope, cwd, memory.name) }))
      .sort((a, b) => b.changedAt - a.changedAt),
  }
}

export async function serveTab(ctx: Context, store: MemoryStore): Promise<void> {
  await ctx.sessionProjections.register(timelineProjection)

  /** The header of a chat, open or not. */
  const headerOf = async (id: SessionId) => {
    const session = ctx.sessions.get(id)
    if (session !== undefined) return session.header
    using observation = await ctx.sessionQuery.observeSession(id, { projectionMode: 'none' })
    return observation.header
  }

  const leave = new Set<() => void>()
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: '/nived-factory/memory',
    async handler(request, response) {
      const id = new URL(request.url!, 'http://localhost').searchParams.get('session') ?? ''
      const header = await headerOf(id as SessionId).catch(() => undefined)
      if (header === undefined) {
        response.writeHead(404).end()
        return
      }
      // Whoever left during the read sends no second "close".
      if (response.destroyed) return
      const { cwd } = header
      const send = () => { response.write(`data: ${JSON.stringify(projectMemory(store, cwd))}\n\n`) }
      const folder = store.folder('project', cwd)
      const unwatch = store.watch((changed) => { if (changed === folder) send() })
      const end = () => { response.end() }
      leave.add(end)
      response.on('close', () => {
        unwatch()
        leave.delete(end)
      })
      response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
      send()
    },
  }))
  ctx.effect(() => () => { for (const end of leave) end() })

  await mountBrowserHalf(ctx)
}
