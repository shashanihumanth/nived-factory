/** Restyles two of dsh's controls: New Session in the sidebar and the buttons under a message. */

/** Only the wide sidebar uses this icon, so the collapsed one keeps dsh's button. */
const NEW_SESSION_ICON = 'dsw-icon-new-chat-outline-medium'
const SIDEBAR = 'html body [data-plugin="@deepseek-ai/dsh-client-ui-sidebar"]'
const NEW_SESSION = `${SIDEBAR} button:has([data-icon=${NEW_SESSION_ICON}])`
/** Buttons with only an icon. The usage button beside them also has text. Named twice to win over dsh's own size. */
const ACTION = 'html body [data-clock][data-clock] button:has(>svg:only-child)'
/** Follows the text size in Settings, as dsh's own buttons do. */
const scaled = (px: number) => `calc(${px}px + var(--dsh-content-font-delta,0px))`

export const css = [
  // The same box as a row below it, such as Plugins.
  `${NEW_SESSION}{height:32px;margin:0 2px -8px;padding:5px 6px;border:0;border-radius:9px;background:none;font-weight:400}`,
  `${NEW_SESSION}:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-2px}`,
  `@media (hover:hover){${NEW_SESSION}:hover{background:var(--dsw-alias-interactive-bg-hover)}}`,
  `${NEW_SESSION} span:has(>[data-icon=${NEW_SESSION_ICON}]){justify-content:flex-start}`,
  `${NEW_SESSION} [data-icon=${NEW_SESSION_ICON}]{width:16px;height:16px}`,
  `#${NEW_SESSION_ICON}{stroke-width:1}`,
  // Closes the gap that set the button apart.
  `${SIDEBAR}:has(button [data-icon=${NEW_SESSION_ICON}]) [data-sidebar-scrollport]{grid-template-rows:0 max-content 2px max-content}`,

  `html body [data-clock]{--dsw-alias-label-tertiary:var(--dsw-alias-label-caption);gap:0}`,
  `html body [data-clock=end]{margin-left:-5px}`,
  `html body [data-turn-tail]>[data-clock=end]{margin-top:-8px}`,
  `html body [data-clock=end]>span:last-child{margin-left:0}`,
  `html body [data-clock=start]>span:first-child{padding-right:6px}`,
  `${ACTION}{width:${scaled(24)};height:${scaled(24)};padding:0}`,
  `${ACTION}>svg{width:${scaled(15)};height:${scaled(15)}}`,
].join('')
