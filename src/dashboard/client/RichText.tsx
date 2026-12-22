/** Shows text that GitHub rendered. Only plain formatting, links and images get through, because anyone may comment on a public issue. */
import * as React from 'react'

const TAGS = new Set([
  'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'del', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'a', 'img',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'details', 'summary', 'kbd', 'sub', 'sup',
])
const EMPTY = new Set(['br', 'hr', 'img'])
const DROPPED = new Set(['script', 'style', 'template', 'svg', 'iframe', 'object', 'input', 'button'])

const webAddress = (value: string | null) => value !== null && /^https:\/\//i.test(value) ? value : undefined

function convert(node: Node, key: number): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent
  if (!(node instanceof Element)) return null
  const tag = node.localName
  if (DROPPED.has(tag) || (tag === 'img' && webAddress(node.getAttribute('src')) === undefined)) return null
  const children = [...node.childNodes].map(convert)
  if (!TAGS.has(tag)) return <React.Fragment key={key}>{children}</React.Fragment>
  const props: Record<string, unknown> = { key }
  if (tag === 'a') Object.assign(props, { href: webAddress(node.getAttribute('href')), target: '_blank', rel: 'noreferrer' })
  if (tag === 'img') Object.assign(props, { src: node.getAttribute('src'), alt: node.getAttribute('alt') ?? '', loading: 'lazy' })
  return EMPTY.has(tag) ? React.createElement(tag, props) : React.createElement(tag, props, ...children)
}

/** `without` drops the section under that heading, for a part that is shown elsewhere. */
export function RichText({ html, without }: { html: string, without?: string }) {
  const content = React.useMemo(() => {
    const { body } = new DOMParser().parseFromString(html, 'text/html')
    const [first] = body.children
    // The line that marks a comment as an agent's.
    if (first?.localName === 'blockquote' && /written by an ai agent/i.test(first.textContent ?? '')) first.remove()
    if (without !== undefined) {
      const blocks = [...body.children]
      const isHeading = (block: Element) => block.matches('h2, .markdown-heading:has(h2)')
      const from = blocks.findIndex(block => isHeading(block) && block.textContent?.trim() === without)
      if (from !== -1) for (const [i, block] of blocks.slice(from).entries()) {
        if (i > 0 && isHeading(block)) break
        block.remove()
      }
    }
    return [...body.childNodes].map(convert)
  }, [html, without])
  return <div className="rich">{content}</div>
}
