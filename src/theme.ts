/** Recolors dsh's own light and dark modes, shows our brand, restyles two controls, greets the user, and replaces the click animation and the sign of a running agent. All are described in `DESIGN.md`. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { brandPage, css as brandCss } from './brand.ts'
import { css as controlsCss } from './controls.ts'
import { css as greetingCss, followName } from './greeting.ts'
import { css as rippleCss, script as rippleScript } from './ripple.ts'
import { css as runningCss, script as runningScript } from './running.ts'

export const name = 'nived-factory-theme'
export const inject = ['webServer']

/** Each color's light and dark value. `DESIGN.md` lists the same values, and a test keeps them equal. */
export const colors = {
  background: ['#ffffff', '#1f1f1f'],
  sidebar: ['#fafafa', '#242424'],
  panel: ['#f3f3f3', '#2a2a2a'],
  dialog: ['#ffffff', '#2a2a2a'],
  raised: ['#ffffff', '#333333'],
  bubble: ['#f3f3f3', '#333333'],
  'inline-code': ['#f2f2f2', '#303030'],
  hover: ['#ededed', '#434343'],
  'hover-tint': ['rgb(0 0 0 / 5%)', 'rgb(255 255 255 / 8%)'],
  selected: ['#d6d6d6', '#454545'],
  'selected-tint': ['rgb(0 0 0 / 14%)', 'rgb(255 255 255 / 15%)'],
  tooltip: ['#1f1f1f', '#454545'],
  'hover-card': ['#1f1f1f', '#2a2a2a'],
  border: ['#e5e5e5', '#363636'],
  'border-strong': ['#dbdbdb', '#434343'],
  'border-menu': ['#e5e5e5', '#5c5c5c'],
  text: ['#191919', '#efefef'],
  'text-secondary': ['#3d3d3d', '#c8c8c8'],
  muted: ['#666666', '#b0b0b0'],
  caption: ['#6f6f6f', '#9b9b9b'],
  disabled: ['#c4c4c4', '#5c5c5c'],
  button: ['#1f1f1f', '#eeeeee'],
  'button-hover': ['#3d3d3d', '#d6d6d6'],
  'on-button': ['#ffffff', '#1f1f1f'],
  accent: ['#c56141', '#c56141'],
  'accent-hover': ['#b05336', '#b05336'],
  'accent-soft': ['#f8e9e4', '#48302a'],
  'accent-text': ['#9c4f36', '#e09b83'],
  'accent-on-dark': ['#e5a48d', '#e5a48d'],
  success: ['#2b7230', '#66bf7b'],
  warning: ['#885909', '#e39b11'],
  error: ['#a32a2c', '#ed9595'],
  assistant: ['#73569c', '#b095da'],
} as const satisfies Record<string, readonly [light: string, dark: string]>

/** The dsh tokens that take each color, without their `--dsw-` prefix. Every other token keeps dsh's value. */
export const tokens: Partial<Record<keyof typeof colors, readonly string[]>> = {
  // The last one is only the badge in agent questions, whose text is `accent`.
  background: ['alias-bg-base', 'alias-bg-document-preview', 'specific-sidebar-nav-item-active-accent'],
  sidebar: ['alias-bg-layer-1', 'specific-sidebar-fill'],
  panel: [
    'alias-bg-module-platform', 'alias-card-fill', 'alias-illustration-background',
    'alias-markdown-code-block', 'alias-markdown-code-block-banner',
  ],
  dialog: ['alias-bg-layer-2'],
  raised: [
    'alias-bg-layer-3', 'alias-button-elevated-fill', 'alias-button-floating-fill',
    'alias-menu-group-header-fill', 'menu-surface-fill', 'specific-input-major',
  ],
  bubble: ['specific-bubble'],
  'inline-code': ['alias-markdown-inline-code', 'alias-markdown-tag', 'alias-markdown-citation'],
  hover: [
    'alias-bg-overlay', 'alias-button-floating-hover', 'alias-button-ghost-active-fill',
    'alias-card-fill-hover', 'alias-interactive-bg-hover-solid', 'alias-illustration-surface', 'specific-selector',
  ],
  selected: ['alias-illustration-backing', 'alias-illustration-detail', 'specific-sidebar-nav-item-active'],
  'hover-tint': ['alias-interactive-bg-hover'],
  'selected-tint': ['alias-interactive-bg-active', 'alias-interactive-bg-hover-accent'],
  tooltip: ['alias-toast-bg', 'alias-tooltip-bg'],
  'hover-card': ['alias-hovercard-bg'],
  border: ['alias-border-l2'],
  'border-strong': ['alias-border-l3', 'alias-border-l4'],
  text: [
    'alias-label-primary', 'alias-label-primary-bluish', 'alias-label-primary-dimmed', 'alias-menu-icon',
    // Sweeps over `accent-text` while an agent works, so it must differ from it.
    'alias-label-deep-diving-shimmer',
  ],
  'text-secondary': ['alias-label-secondary', 'alias-label-document-preview'],
  muted: ['alias-label-tertiary'],
  caption: ['alias-label-caption', 'alias-appearance-selected-border', 'alias-button-ghost-active-border', 'alias-border-selected'],
  disabled: ['alias-label-dimmed'],
  button: ['alias-button-primary-fill', 'alias-button-contrast-fill'],
  'button-hover': ['alias-button-primary-hover'],
  'on-button': ['alias-label-primary-foreground'],
  accent: ['alias-button-info-fill', 'alias-brand-primary', 'alias-brand-primary-new-colorprimary-new-color', 'alias-onboarding-accent'],
  'accent-hover': ['alias-button-info-hover'],
  'accent-soft': ['alias-state-business-tertiary', 'specific-bubble-highlight'],
  'accent-text': ['alias-link', 'alias-state-business-primary', 'alias-label-deep-diving'],
  'accent-on-dark': ['alias-toast-action'],
  success: ['alias-state-success-primary'],
  warning: ['alias-state-warn-primary', 'alias-state-warn-label'],
  error: ['alias-state-error-primary'],
}

const drawnBy = (plugin: string) => `[data-plugin="@deepseek-ai/dsh-client-ui-${plugin}"]`

/** Places where a token needs another color than in the rest of dsh. */
export const exceptions: readonly (readonly [place: string, tokens: readonly string[], color: keyof typeof colors])[] = [
  // dsh mixes these two, blue and red, into violet. With our coral the mix is red, like an error.
  [`${drawnBy('trajectory')} :is([data-role-kind=message],[data-timeline-span=message],aside)`,
    ['alias-brand-primary-new-colorprimary-new-color', 'alias-state-error-secondary'], 'assistant'],
  // Small text, for which `accent` is too light.
  [`:is(${drawnBy('user-questions')},${drawnBy('model-selection')})`, ['alias-button-info-fill'], 'accent-text'],
  [`${drawnBy('settings-subagent')} button:not([role=switch])`, ['alias-brand-primary'], 'accent-text'],
  // The icon on a failed upload, over `error`.
  [drawnBy('attachment'), ['alias-label-on-color'], 'on-button'],
  // A menu has the same color as the message box it opens over.
  ['[data-menu-material]', ['elevation-stroke-color'], 'border-menu'],
]

function declarations(mode: 0 | 1): string {
  return Object.entries(tokens)
    .flatMap(([color, names]) => names.map(token => `--dsw-${token}:${colors[color as keyof typeof colors][mode]}`))
    .join(';')
}

/** `html` makes these rules win over dsh's own, which load later on plain `body`. */
export const css = `html body{${declarations(0)}}html body[data-ds-dark-theme]{${declarations(1)}}`
  + exceptions.flatMap(([place, names, color]) => (['', '[data-ds-dark-theme]'] as const)
    .map((dark, mode) => `html body${dark} ${place}{${names.map(token => `--dsw-${token}:${colors[color][mode]}`).join(';')}}`)).join('')

export function apply(ctx: Context): void {
  const userName = followName(ctx)
  // In the page itself, so the colors are there from the first paint. Open pages change when they reload.
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'style', text: css + brandCss + controlsCss + rippleCss + runningCss + greetingCss(userName()) }, { kind: 'script', placement: 'head', text: rippleScript }, { kind: 'script', placement: 'head', text: runningScript })
  })
  ctx.effect(() => ctx.webServer.tapIndex(brandPage))
}
