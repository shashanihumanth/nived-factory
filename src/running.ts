/** Replaces the whale tail and "Deep diving" at the end of a chat, while an agent works, with our character and a funny line. */
import { artwork, dataUrl, still } from './brand.ts'

export const lines = [
  'Sweating binaries', 'Hammering semicolons', 'Bribing the compiler', 'Herding pointers', 'Greasing the pipeline', 'Welding brackets',
  'Feeding the hamsters', 'Interrogating a bug', 'Burning midnight tokens', 'Polishing the stack trace', 'Untangling spaghetti', 'Tightening loose types',
]

/** Runs in the page, from its source text, so it can use nothing from outside itself. */
function follow(lines: readonly string[]): void {
  const CHANGE_AFTER = 20_000
  /** Only dsh's English text. Other languages keep dsh's own. */
  const DSH_TEXT = /^Deep diving/
  const COPY = 'data-shimmer-text'
  const shown = new WeakMap<Element, { line: string, since: number }>()
  let last = ''

  function lineFor(row: Element): string {
    const current = shown.get(row)
    if (current && Date.now() - current.since < CHANGE_AFTER) return current.line
    const others = lines.filter(line => line !== last)
    last = others[Math.floor(Math.random() * others.length)]!
    shown.set(row, { line: last, since: Date.now() })
    return last
  }

  // dsh writes its text again every second. This runs after each write and before the browser draws it.
  new MutationObserver(() => {
    for (const row of document.querySelectorAll('[data-chat-running]')) {
      const status = row.querySelector('[role=status]')
      if (status && DSH_TEXT.test(status.textContent)) status.firstChild!.nodeValue = 'Working'
      const text = row.querySelector('[data-shimmer]')
      if (!text) continue
      const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode
        if (!DSH_TEXT.test(node.nodeValue!)) continue
        node.nodeValue = node.nodeValue!.replace(DSH_TEXT, lineFor(row))
        // Screen readers get the plain status instead.
        text.setAttribute('aria-hidden', 'true')
      }
      // The copy that the light sweeps over must match the text letter by letter.
      for (const copy of text.querySelectorAll(`[${COPY}]`)) {
        const value = copy.getAttribute(COPY)!
        if (DSH_TEXT.test(value)) copy.setAttribute(COPY, value.replace(DSH_TEXT, lineFor(row)))
      }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributeFilter: [COPY] })
}

export const script = `(${follow})(${JSON.stringify(lines)})`

const character = artwork('working.svg')
/** dsh's icon, found by the view box of its still whale because its class names change with every build. */
const ICON = 'html body [data-chat-running] span:has(>svg[viewBox="0 0 16 16"])'
/** Follows the text size in Settings, as dsh's own icon does. */
const SIZE = 'calc(20px + var(--dsh-content-font-delta,0px))'

export const css = [
  `${ICON}{width:${SIZE};height:${SIZE};background:url("${dataUrl(character)}") center/contain no-repeat}`,
  `${ICON}>*{display:none}`,
  // Set here because the image itself cannot see these preferences.
  `@media (prefers-reduced-motion:reduce),(forced-colors:active){${ICON}{background-image:url("${dataUrl(still(character))}")}}`,
].join('')
