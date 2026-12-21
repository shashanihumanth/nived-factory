/** Recolors dsh's own light and dark modes. The colors and where they go are described in `DESIGN.md`. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'

export const name = 'nived-factory-theme'

/** Each color's light and dark value. `DESIGN.md` lists the same values, and a test keeps them equal. */
export const colors = {
  background: ['#ffffff', '#1f1f1f'],
  sidebar: ['#fafafa', '#242424'],
  panel: ['#f3f3f3', '#2a2a2a'],
  dialog: ['#ffffff', '#2a2a2a'],
  raised: ['#ffffff', '#333333'],
  bubble: ['#f3f3f3', '#333333'],
  'inline-code': ['#f2f2f2', '#303030'],
  hover: ['#ededed', '#3d3d3d'],
  'hover-tint': ['rgb(0 0 0 / 5%)', 'rgb(255 255 255 / 8%)'],
  selected: ['#d6d6d6', '#454545'],
  'selected-tint': ['rgb(0 0 0 / 14%)', 'rgb(255 255 255 / 15%)'],
  tooltip: ['#1f1f1f', '#454545'],
  border: ['#e5e5e5', '#363636'],
  'border-strong': ['#dbdbdb', '#434343'],
  text: ['#191919', '#efefef'],
  'text-secondary': ['#3d3d3d', '#c8c8c8'],
  muted: ['#666666', '#9e9e9e'],
  caption: ['#767676', '#909090'],
  disabled: ['#c4c4c4', '#5c5c5c'],
  button: ['#1f1f1f', '#eeeeee'],
  'button-hover': ['#3d3d3d', '#d6d6d6'],
  'on-button': ['#ffffff', '#1f1f1f'],
  accent: ['#c56141', '#c56141'],
  'accent-hover': ['#b05336', '#b05336'],
  'accent-soft': ['#f8e9e4', '#48302a'],
  'accent-text': ['#9c4f36', '#d98a6f'],
  success: ['#327c35', '#5db872'],
  warning: ['#885909', '#e39b11'],
  error: ['#a32a2c', '#e88080'],
} as const satisfies Record<string, readonly [light: string, dark: string]>

/** The dsh tokens that take each color, without their `--dsw-` prefix. Every other token keeps dsh's value. */
export const tokens: Record<keyof typeof colors, readonly string[]> = {
  background: ['alias-bg-base', 'alias-bg-document-preview', 'specific-login-input'],
  sidebar: ['alias-bg-layer-1', 'specific-sidebar-fill'],
  panel: [
    'alias-bg-module-platform', 'alias-bg-multi-select', 'alias-card-fill', 'alias-illustration-background',
    'alias-markdown-code-block', 'alias-markdown-code-block-banner', 'alias-markdown-code-segment-unselected',
    'alias-markdown-placeholder', 'specific-tip',
  ],
  dialog: ['alias-bg-layer-2'],
  raised: [
    'alias-bg-layer-3', 'alias-button-elevated-fill', 'alias-button-floating-fill', 'alias-markdown-code-segment-selected',
    'alias-menu-group-header-fill', 'menu-surface-fill', 'specific-input-major',
  ],
  bubble: ['specific-bubble'],
  'inline-code': ['alias-markdown-inline-code', 'alias-markdown-tag', 'alias-markdown-citation'],
  hover: [
    'alias-bg-overlay', 'alias-button-floating-hover', 'alias-button-ghost-active-fill', 'alias-button-primary-dimmed',
    'alias-card-fill-hover', 'alias-interactive-bg-hover-solid', 'alias-illustration-surface', 'specific-selector',
  ],
  selected: [
    'alias-button-ghost-active-hover', 'alias-illustration-backing', 'alias-illustration-detail',
    'specific-sidebar-nav-item-active', 'specific-sidebar-nav-item-active-accent',
  ],
  'hover-tint': ['alias-interactive-bg-hover'],
  'selected-tint': ['alias-interactive-bg-active', 'alias-interactive-bg-hover-accent'],
  tooltip: ['alias-hovercard-bg', 'alias-toast-bg', 'alias-tooltip-bg'],
  border: ['alias-border-l2'],
  'border-strong': ['alias-border-l3', 'alias-border-l4'],
  text: ['alias-label-primary', 'alias-label-primary-bluish', 'alias-label-primary-dimmed', 'alias-brand-text', 'alias-menu-icon'],
  'text-secondary': ['alias-label-secondary', 'alias-label-document-preview'],
  muted: ['alias-label-tertiary'],
  caption: ['alias-label-caption', 'alias-appearance-selected-border', 'alias-button-ghost-active-border', 'alias-border-selected'],
  disabled: ['alias-label-dimmed'],
  button: ['alias-button-primary-fill', 'alias-button-contrast-fill', 'alias-brand-primary-invert'],
  'button-hover': ['alias-button-primary-hover'],
  'on-button': ['alias-label-primary-foreground'],
  accent: ['alias-button-info-fill', 'alias-brand-primary', 'alias-brand-primary-new-colorprimary-new-color', 'alias-onboarding-accent'],
  'accent-hover': ['alias-button-info-hover'],
  'accent-soft': ['alias-state-business-tertiary', 'specific-bubble-highlight'],
  'accent-text': [
    'alias-link', 'alias-state-business-primary', 'alias-label-deep-diving', 'alias-label-deep-diving-shimmer',
  ],
  success: ['alias-state-success-primary'],
  warning: ['alias-state-warn-primary', 'alias-state-warn-label'],
  error: ['alias-state-error-primary'],
}

function declarations(mode: 0 | 1): string {
  return Object.entries(tokens)
    .flatMap(([color, names]) => names.map(token => `--dsw-${token}:${colors[color as keyof typeof colors][mode]}`))
    .join(';')
}

/** `html` makes these rules win over dsh's own, which load later on plain `body`. */
export const css = `html body{${declarations(0)}}html body[data-ds-dark-theme]{${declarations(1)}}`

export function apply(ctx: Context): void {
  // In the page itself, so the colors are there from the first paint. Open pages change when they reload.
  ctx.on('webserver/index-inject', (table) => { table.push({ kind: 'style', text: css }) })
}
