/** Replaces the whale tail and "Deep diving" at the end of a chat, while an agent works, with a funny line and our character acting it out. */
import { dataUrl } from './brand.ts'
import { picture, scenes } from './running-scenes.ts'

/** Runs in the page, from its source text, so it can use nothing from outside itself. */
function follow(all: typeof scenes, draw: typeof picture): void {
  const CHANGE_AFTER = 20_000
  /** Only dsh's English text. Other languages keep dsh's own. */
  const DSH_TEXT = /^Deep diving/
  const COPY = 'data-shimmer-text'
  const ICON = 'span:has(>svg[viewBox="0 0 16 16"])'
  const image = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  /** What we add for a line, taken away again when the language changes. */
  const SCENE = ['--factory-scene', '--factory-still']
  const shown = new WeakMap<Element, { line: string, since: number }>()
  let last = ''

  function lineFor(row: Element): string {
    const current = shown.get(row)
    if (current && Date.now() - current.since < CHANGE_AFTER) return current.line
    const others = Object.keys(all).filter(line => line !== last)
    last = others[Math.floor(Math.random() * others.length)]!
    shown.set(row, { line: last, since: Date.now() })
    const [shapes, movement] = all[last]!
    const pictures = [draw(shapes, movement), draw(shapes)]
    SCENE.forEach((name, i) => row.querySelector<HTMLElement>(ICON)?.style.setProperty(name, image(pictures[i]!)))
    return last
  }

  // dsh writes its text again every second. This runs after each write and before the browser draws it.
  new MutationObserver(() => {
    for (const row of document.querySelectorAll('[data-chat-running]')) {
      const status = row.querySelector('[role=status]')
      if (status && DSH_TEXT.test(status.textContent)) status.firstChild!.nodeValue = 'Working'
      const text = row.querySelector('[data-shimmer]')
      if (!text) continue
      // The copy beside it has no text of its own, so this is the line.
      const node = document.createTreeWalker(text, NodeFilter.SHOW_TEXT).nextNode()
      if (!node) continue
      const written = node.nodeValue!
      if (DSH_TEXT.test(written)) {
        node.nodeValue = written.replace(DSH_TEXT, lineFor(row))
        // Screen readers get the running time without the joke.
        text.setAttribute('role', 'img')
        text.setAttribute('aria-label', written.replace(DSH_TEXT, 'Working').replace(/\W+$/, ''))
        text.firstElementChild!.setAttribute('aria-hidden', 'true')
      } else if (shown.has(row) && !written.startsWith(shown.get(row)!.line)) {
        shown.delete(row)
        text.removeAttribute('role')
        text.removeAttribute('aria-label')
        text.firstElementChild!.removeAttribute('aria-hidden')
        SCENE.forEach(name => row.querySelector<HTMLElement>(ICON)?.style.removeProperty(name))
      }
      // The copy that the light sweeps over must match the text letter by letter.
      for (const copy of text.querySelectorAll(`[${COPY}]`)) {
        const value = copy.getAttribute(COPY)!
        if (DSH_TEXT.test(value)) copy.setAttribute(COPY, value.replace(DSH_TEXT, lineFor(row)))
      }
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributeFilter: [COPY] })
}

export const script = `(${follow})(${JSON.stringify(scenes)},${picture})`

/** Shown beside the text of other languages, which has no scene of its own. */
const [shapes, movement] = scenes['Sweating binaries']!
/** dsh's icon, found by the view box of its still whale because its class names change with every build. */
const ICON = 'html body [data-chat-running] span:has(>svg[viewBox="0 0 16 16"])'
/** The icon and the text beside it. */
const CONTENT = 'html body [data-chat-running]>span:has(>span>svg[viewBox="0 0 16 16"])'
/** Follows the text size in Settings, as dsh's own icon does. */
const HEIGHT = 'calc(20px + var(--dsh-content-font-delta,0px))'

export const css = [
  `${ICON}{width:calc(1.5*${HEIGHT});height:${HEIGHT};background:var(--factory-scene,url("${dataUrl(picture(shapes, movement))}")) center/contain no-repeat}`,
  `${ICON}>*{display:none}`,
  // Our lines are longer than dsh's, so on a narrow page they take a second row instead of running off the edge.
  `${CONTENT}{max-width:100%;height:auto;min-height:calc(28px + var(--dsh-content-font-delta,0px))}`,
  // Set here because the image itself cannot see these preferences.
  `@media (prefers-reduced-motion:reduce),(forced-colors:active){${ICON}{background-image:var(--factory-still,url("${dataUrl(picture(shapes))}"))}}`,
].join('')
