/** Registers a `web_fetch` provider that removes page clutter before dsh cuts long pages. */
import type { Context } from '@deepseek-ai/cordis'
import type { WebFetchProvider } from '@deepseek-ai/dsh-web'
import { DEFAULT_USER_AGENT, HttpFetchProvider } from '@deepseek-ai/dsh-web-fetch-http'

export const name = 'nived-factory-web-fetch'
export const inject = ['web']

export function apply(ctx: Context): void {
  // dsh's own fetcher and limits, except that it must not cut the page before the clutter is gone.
  const direct = new HttpFetchProvider({
    maxResponseBytes: 5_000_000,
    maxBodyChars: 5_000_000,
    timeoutMs: 30_000,
    maxRedirects: 5,
    userAgent: DEFAULT_USER_AGENT,
  })
  const provider: WebFetchProvider = {
    id: 'full-page',
    title: 'Direct fetch, full pages',
    description: {
      en: 'Free. Like Direct fetch, but reads the main content of long pages that Direct fetch cuts short. Does not support pages that need JavaScript or sign-in, or PDFs.',
    },
    available: () => direct.available(),
    async fetch(request, signal) {
      const result = await direct.fetch(request, signal)
      if (result.body.kind !== 'html') return result
      return { ...result, body: { kind: 'html', content: mainContent(result.body.content) } }
    },
  }
  ctx.web.registerFetchProvider(provider)
}

// Tag names are matched up to their end, because pages also have elements such as <template-card> and <main-nav>.

/** Elements that dsh drops anyway. An unclosed one runs to the end of the page, which also keeps matching linear. */
const HIDDEN = /<!--[\s\S]*?(?:-->|$)|<(script|style|noscript|template)(?=[\s/>])[\s\S]*?(?:<\/\1\s*>|$)/gi
const TAG = /<[a-z][^<>]*>/gi
/** Bulky attributes that do not affect the text. Classes that name a code block's language stay. */
const BULK = /\s(?:class(?!=["'][^"']*(?:highlight|lang(?:uage)?)-)|data-[\w-]+|d|srcset)=(?:"[^"]*"|'[^']*')/gi
/** Navigation menus. A match never spans the start of another menu, which keeps matching linear. */
const MENU = /<nav(?=[\s/>])(?:(?!<nav(?=[\s/>]))[\s\S])*?<\/nav\s*>/gi
/** Below this much text, `<main>` is probably an empty shell, so the whole page is kept. */
const MIN_MAIN_TEXT = 200

/** Reduces a page to its title and `<main>` element, or to the whole page when it has no usable `<main>`. */
function mainContent(html: string): string {
  const page = html.replace(HIDDEN, '').replace(TAG, tag => tag.replace(BULK, ''))
  const start = page.search(/<main(?=[\s/>])/i)
  const end = [...page.matchAll(/<\/main(?=[\s/>])/gi)].at(-1)?.index ?? -1
  if (start === -1 || end < start) return closeTags(page)
  const main = page.slice(start, end).replace(MENU, '')
  if (main.replace(TAG, '').trim().length < MIN_MAIN_TEXT) return closeTags(page)
  return closeTags(`${page.match(/<title\b[^<]*<\/title\s*>/i)?.[0] ?? ''}${main}</main>`)
}

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '))
/** Open elements that HTML ends on its own when the key element starts. */
const ENDED_BY: Record<string, string[]> = {
  p: ['p'],
  li: ['p', 'li'],
  dt: ['p', 'dt', 'dd'],
  dd: ['p', 'dt', 'dd'],
  td: ['p', 'td', 'th'],
  th: ['p', 'td', 'th'],
  tr: ['p', 'td', 'th', 'tr'],
}
/** dsh refuses to convert pages nested deeper than this, so there is no point in closing their tags. */
const MAX_DEPTH = 512

/** Writes the end tags that HTML lets authors leave out, because dsh counts each missing one as deeper nesting. */
function closeTags(html: string): string {
  const open: string[] = []
  const closeFrom = (index: number) => open.splice(index).reverse().map(name => `</${name}>`).join('')
  return html.replace(/<(\/?)([a-z][\w-]*)[^<>]*>/gi, (tag: string, slash: string, rawName: string) => {
    const name = rawName.toLowerCase()
    if (open.length > MAX_DEPTH || VOID.has(name)) return tag
    if (slash) {
      const index = open.lastIndexOf(name)
      return index === -1 ? '' : closeFrom(index)
    }
    if (tag.endsWith('/>')) return tag
    let index = open.length
    while (index > 0 && ENDED_BY[name]?.includes(open[index - 1]!)) index--
    const ended = closeFrom(index)
    open.push(name)
    return ended + tag
  }) + (open.length > MAX_DEPTH ? '' : closeFrom(0))
}
