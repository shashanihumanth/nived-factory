/** Shows the Nived Factory logo and name in dsh's sidebar and browser tab. The artwork is in `brand/`. */
import { readFileSync } from 'node:fs'

export const artwork = (file: string) => readFileSync(new URL(`../brand/${file}`, import.meta.url), 'utf8')
export const dataUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`
/** The same drawing without its movement. */
export const still = (svg: string) => svg.replace(/<style>.*<\/style>/s, '')

const logo = artwork('logo.svg')
/** For the browser tab, where browsers draw one frame anyway, and for people who ask for less motion. */
const stillLogo = still(logo)

/** dsh's own drawings, found by their view box because its class names change with every build. */
const LOGO = 'svg[viewBox="0 0 23.16 17.04"]'
const NAME = 'svg[viewBox="26 0 156 24"]'
/** The same logo is also on the new session page, which keeps dsh's. */
const SIDEBAR_LOGO = `:is([data-window-drag],[data-sidebar-toggle]) ${LOGO}`

/** Draws ours over dsh's emptied drawings. If dsh ever changes them, its own brand shows again. */
export const css = [
  `:is(${SIDEBAR_LOGO},${NAME})>*{display:none}`,
  `${SIDEBAR_LOGO}{width:24px;height:24px;background:url("${dataUrl(logo)}") center/contain no-repeat}`,
  // Set here because the image itself cannot see this preference.
  `@media (prefers-reduced-motion:reduce){${SIDEBAR_LOGO}{background-image:url("${dataUrl(stillLogo)}")}}`,
  // One mask, two colors: the gradient switches between the words.
  `${NAME}{width:115px;background:linear-gradient(90deg,var(--dsw-alias-label-primary) 55px,var(--dsw-alias-label-tertiary) 0);`
    + `mask:url("${dataUrl(artwork('name.svg'))}") left/115px 24px no-repeat}`,
].join('')

/** dsh's page code always writes its own name into the tab title, so this renames it on the way in. */
export const titleScript = `{const title=Object.getOwnPropertyDescriptor(Document.prototype,'title');`
  + `Object.defineProperty(document,'title',{configurable:true,get(){return title.get.call(this)},`
  + `set(text){title.set.call(this,String(text).replace(/(^| — )DeepSeek Harness$/,'$1Nived Factory'))}})}`

/** Puts our icon and title into dsh's page. */
export function brandPage(html: string): string {
  return html
    .replace(/<link rel="icon"[^>]*>\s*/g, '')
    .replace(/<title>[^<]*<\/title>/, () =>
      `<title>Nived Factory</title><link rel="icon" type="image/svg+xml" href="${dataUrl(stillLogo)}"><script>${titleScript}</script>`)
}
