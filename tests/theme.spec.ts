import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { IndexInjection } from '@deepseek-ai/dsh-host-webserver'
import * as theme from '../src/theme.ts'

const { colors, tokens } = theme

/** WCAG contrast between two `#rrggbb` colors. */
function contrast(a: string, b: string): number {
  const [light, dark] = [a, b].map((color) => {
    const [r, g, blue] = [1, 3, 5].map((at) => {
      const channel = Number.parseInt(color.slice(at, at + 2), 16) / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * blue!
  }).sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

test('DESIGN.md lists exactly the colors in the code', () => {
  const design = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')
  const rows = [...design.matchAll(/^\| `([^`]+)` \| `([^`]+)` \| `([^`]+)` \|/gm)].map(([, name, light, dark]) => [name, [light, dark]])
  assert.deepEqual(rows, Object.entries(colors))
})

test('text is readable on its surfaces in both modes', () => {
  const surfaces = ['background', 'sidebar', 'panel', 'dialog', 'raised', 'bubble'] as const
  const pairs = [
    ...(['text', 'text-secondary', 'muted', 'accent-text', 'success', 'warning', 'error'] as const)
      .flatMap(text => surfaces.map(surface => [text, surface] as const)),
    ['text', 'inline-code'], ['text', 'hover'], ['muted', 'hover'], ['text', 'selected'], ['on-button', 'button'], ['on-button', 'button-hover'],
    ['accent-on-dark', 'tooltip'],
  ] as const
  const unreadable = pairs.flatMap(([text, surface]) => ([0, 1] as const)
    .map(mode => [text, surface, mode, contrast(colors[text][mode], colors[surface][mode])] as const)
    .filter(([,,, ratio]) => ratio < 4.5))
  assert.deepEqual(unreadable, [])
})

test('the sweep over the text of a running agent is visible', () => {
  const colorOf = (token: string) => Object.entries(tokens).find(([, names]) => names.includes(token))?.[0]
  assert.notEqual(colorOf('alias-label-deep-diving-shimmer'), colorOf('alias-label-deep-diving'))
})

test('no token takes two colors', () => {
  const all = Object.values(tokens).flat()
  assert.equal(new Set(all).size, all.length)
})

test('adds its styles to the page only while it is on', async () => {
  const ctx = new Context()
  const rows = () => {
    const table: IndexInjection[] = []
    ctx.emit('webserver/index-inject', table, undefined as never)
    return table
  }
  const plugin = await ctx.plugin(theme)
  assert.deepEqual(rows(), [{ kind: 'style', text: theme.css }])
  assert.match(theme.css, /^html body\{[^{}]*--dsw-alias-bg-base:#ffffff;[^{}]*\}html body\[data-ds-dark-theme\]\{[^{}]*--dsw-alias-bg-base:#1f1f1f;[^{}]*\}$/)
  await plugin.dispose()
  assert.deepEqual(rows(), [])
})
