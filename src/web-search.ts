/** Registers a SearXNG instance as a provider for the `web_search` tool. */
import type { Context } from '@deepseek-ai/cordis'
import { WebError, type WebSearchProvider, type WebSearchSource } from '@deepseek-ai/dsh-web'
import z from '@deepseek-ai/schemastery'

export const name = 'nived-factory-web-search'
export const inject = ['web']

export interface Config {
  /** Address of the SearXNG instance, including any path prefix. */
  baseURL: string
}

export const Config: z<Config> = z.object({
  baseURL: z.string().default('http://127.0.0.1:8080'),
})

/**
 * Prefixes that make SearXNG read a word as a command: `!npm` picks an engine, `!!g` leaves for another site,
 * `:has` sets a language and `<5` a timeout. The word itself would be missing from the search.
 */
const COMMAND_PREFIX = /(?<!\S)(?:[!:]+(?=[\p{L}\p{N}])|<(?=\d+(?!\S)))/gu

interface SearchResponse {
  results: { url?: string | null, title?: string | null, content?: string | null, publishedDate?: string | null }[]
  /** `[engine, reason]` for each engine that failed. */
  unresponsive_engines: [string, string][]
}

interface InstanceConfig {
  engines: { name: string, enabled: boolean, categories: string[] }[]
}

export function apply(ctx: Context, { baseURL }: Config): void {
  const base = new URL(baseURL.endsWith('/') ? baseURL : `${baseURL}/`)
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error(`${name}: baseURL must be an http or https address`)
  }
  // Error messages show the address to the model, so it must never hold a secret.
  if (base.username || base.password) {
    throw new Error(`${name}: baseURL must not contain a username or password`)
  }

  const provider: WebSearchProvider = {
    id: 'searxng',
    title: 'SearXNG',
    description: { en: 'Free search through your own SearXNG instance. No API key needed.' },
    available: () => true,
    async search({ query }, signal) {
      const path = `search?${new URLSearchParams({ q: query.replace(COMMAND_PREFIX, ''), format: 'json' })}`
      const response = await getJson<SearchResponse>(base, path, 'results', signal)
      const failures = response.unresponsive_engines ?? []
      if (response.results.length === 0 && failures.length > 0) {
        const { engines } = await getJson<InstanceConfig>(base, 'config', 'engines', signal)
        const failed = new Set(failures.map(([engine]) => engine))
        const searched = engines.filter(engine => engine.enabled && engine.categories.includes('general'))
        if (searched.every(engine => failed.has(engine.name))) {
          const reasons = failures.map(([engine, reason]) => `${engine} (${reason})`).join(', ')
          throw new WebError(`Every SearXNG search engine failed: ${reasons}. Try again later.`, 'WEB_PROVIDER_ERROR')
        }
      }
      return { sources: response.results.flatMap(toSource), truncated: false }
    },
  }
  ctx.web.registerSearchProvider(provider)
}

function toSource({ url, title, content, publishedDate }: SearchResponse['results'][number]): WebSearchSource[] {
  if (!url) return []
  return [{
    url,
    ...title ? { title } : {},
    // The UI shows `snippet`; the model reads `summary`, which dsh caps in length.
    ...content ? { snippet: content, summary: content } : {},
    ...publishedDate ? { publishedAt: publishedDate } : {},
  }]
}

/** Reads one SearXNG endpoint whose body must hold an array under `listKey`. */
async function getJson<T>(base: URL, path: string, listKey: keyof T, signal?: AbortSignal): Promise<T> {
  try {
    // A redirect could send the query to another site, so it is never followed.
    const response = await fetch(new URL(path, base), { redirect: 'manual', ...signal ? { signal } : {} })
    if (!response.ok) {
      await response.body?.cancel()
      const hint = response.status === 403 ? ' Enable "json" under search.formats in its settings.yml.' : ''
      throw new WebError(`SearXNG at ${base.href} answered HTTP ${response.status}.${hint}`, 'WEB_PROVIDER_ERROR')
    }
    const body = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return undefined
      throw error
    }) as T | null | undefined
    if (!Array.isArray(body?.[listKey])) {
      throw new WebError(`SearXNG at ${base.href} returned an invalid response`, 'WEB_PROVIDER_ERROR')
    }
    return body
  } catch (error) {
    if (signal?.aborted) throw new WebError('SearXNG search aborted', 'WEB_ABORTED', { cause: signal.reason })
    if (error instanceof WebError) throw error
    throw new WebError(
      `Cannot reach SearXNG at ${base.href}. Ask the user to check that it is running.`,
      'WEB_PROVIDER_ERROR',
      { cause: error },
    )
  }
}
