import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { IndexInjection } from '@deepseek-ai/dsh-host-webserver'
import { brandPage, css as brandCss, titleScript } from '../src/brand.ts'
import { css as controlsCss } from '../src/controls.ts'
import { computerName, css as greetingCss } from '../src/greeting.ts'
import { css as rippleCss, script as rippleScript } from '../src/ripple.ts'
import { css as runningCss, script as runningScript } from '../src/running.ts'
import * as theme from '../src/theme.ts'

const { colors, tokens } = theme

type Rgb = [number, number, number]
const rgb = (hex: string) => [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16)) as Rgb
/** `top` with the given opacity over `below`. */
const blend = (top: Rgb, opacity: number, below: Rgb) => top.map((channel, i) => channel * opacity + below[i]! * (1 - opacity)) as Rgb

/** WCAG contrast between two colors. */
function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [a, b].map((color) => {
    const [r, g, blue] = color.map(value => value / 255)
      .map(channel => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * blue!
  }).sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

test('DESIGN.md lists exactly the colors in the code', () => {
  const design = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')
  const rows = [...design.matchAll(/^\| `([^`]+)` \| `([^`]+)` \| `([^`]+)` \|/gm)].map(([, name, light, dark]) => [name, [light, dark]])
  assert.deepEqual(rows, Object.entries(colors))
})

const surfaces = ['background', 'sidebar', 'panel', 'dialog', 'raised', 'bubble'] as const

test('text is readable on its surfaces in both modes', () => {
  const pairs = [
    ...(['text', 'text-secondary', 'muted', 'caption', 'accent-text', 'success', 'warning', 'error'] as const)
      .flatMap(text => surfaces.map(surface => [text, surface] as const)),
    ['text', 'inline-code'], ['text', 'hover'], ['muted', 'hover'], ['text', 'selected'], ['on-button', 'button'], ['on-button', 'button-hover'],
    ['accent-on-dark', 'tooltip'], ['on-button', 'error'],
  ] as const
  const unreadable = pairs.flatMap(([text, surface]) => ([0, 1] as const)
    .map(mode => [text, surface, mode, contrast(rgb(colors[text][mode]), rgb(colors[surface][mode]))] as const)
    .filter(([,,, ratio]) => ratio < 4.5))
  assert.deepEqual(unreadable, [])
})

test('text is readable where dsh lays a see-through color under it', () => {
  // dsh's own values: tags and badges use 10% of their text color, delete buttons a red hover, Trajectory labels 15%.
  const dangerHover = [[[236, 19, 19], 0.05], [[242, 90, 90], 0.15]] as const
  const hover = [[[0, 0, 0], 0.05], [[255, 255, 255], 0.08]] as const
  const unreadable = ([0, 1] as const).flatMap((mode) => {
    const color = (name: keyof typeof colors) => rgb(colors[name][mode])
    const under = (tint: readonly [readonly number[], number], surface: Rgb) => blend(tint[0] as Rgb, tint[1], surface)
    return [
      ...surfaces.flatMap(surface => [
        ...(['success', 'error', 'accent-text'] as const).map(text => [`${text} tag`, surface, contrast(color(text), blend(color(text), 0.1, color(surface)))] as const),
        ['error on delete hover', surface, contrast(color('error'), under(dangerHover[mode], color(surface)))] as const,
        ...(['text', 'text-secondary', 'muted'] as const).map(text => [`${text} on hover`, surface, contrast(color(text), under(hover[mode], color(surface)))] as const),
      ]),
      ['assistant label', 'sidebar', contrast(color('assistant'), blend(color('assistant'), 0.15, color('sidebar')))] as const,
    ].filter(([,, ratio]) => ratio < 4.5).map(found => [mode, ...found])
  })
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
  const taps: unknown[] = []
  ctx.provide('webServer', { tapIndex: (transform: unknown) => {
    taps.push(transform)
    return () => { taps.splice(taps.indexOf(transform), 1) }
  } } as never)
  const rows = () => {
    const table: IndexInjection[] = []
    ctx.emit('webserver/index-inject', table, undefined as never)
    return table
  }
  const plugin = await ctx.plugin(theme)
  assert.deepEqual(rows(), [
    { kind: 'style', text: theme.css + brandCss + controlsCss + rippleCss + runningCss + greetingCss(computerName()) },
    { kind: 'script', placement: 'head', text: rippleScript },
    { kind: 'script', placement: 'head', text: runningScript },
  ])
  assert.deepEqual(taps, [brandPage])
  assert.match(theme.css, /^html body\{[^{}]*--dsw-alias-bg-base:#ffffff;[^{}]*\}html body\[data-ds-dark-theme\]\{[^{}]*--dsw-alias-bg-base:#1f1f1f;[^{}]*\}/)
  assert.ok(theme.css.includes(`html body [data-menu-material]{--dsw-elevation-stroke-color:${colors['border-menu'][0]}}`))
  assert.ok(theme.css.includes(`html body[data-ds-dark-theme] [data-menu-material]{--dsw-elevation-stroke-color:${colors['border-menu'][1]}}`))
  await plugin.dispose()
  assert.deepEqual(rows(), [])
  assert.deepEqual(taps, [])
})

test('the logo uses the accent color', () => {
  for (const file of ['../brand/logo.svg', '../src/running-scenes.ts', '../docs/logo.svg']) {
    assert.ok(readFileSync(new URL(file, import.meta.url), 'utf8').includes(`fill="${colors.accent[0]}"`), file)
  }
})

test('the logo moves in a few steps, because a smooth animation uses a third of a processor core all day', () => {
  const logo = readFileSync(new URL('../brand/logo.svg', import.meta.url), 'utf8')
  assert.match(logo, /animation-timing-function:step-end/)
  assert.ok(logo.match(/%\{transform/g)!.length <= 40)
})

test('the page gets our title and a single still icon', () => {
  const page = brandPage(`<head>
    <link rel="icon" type="image/svg+xml" href="./favicon-dark.svg" media="(prefers-color-scheme: dark)" />
    <link rel="icon" type="image/svg+xml" href="./favicon.svg" media="(prefers-color-scheme: light)" />
    <title>DeepSeek Harness</title></head>`)
  assert.equal(page.match(/<title>(.*?)<\/title>/)?.[1], 'Nived Factory')
  const icons = [...page.matchAll(/<link rel="icon"[^>]*href="data:image\/svg\+xml,([^"]*)"/g)].map(match => decodeURIComponent(match[1]!))
  assert.ok(page.includes(titleScript))
  assert.equal(page.match(/rel="icon"/g)?.length, 1)
  assert.match(icons[0]!, /^<svg[^]*<\/svg>\s*$/)
  assert.doesNotMatch(icons[0]!, /animation/)
})

test('renames dsh in the tab title and leaves session names alone', () => {
  class Document { stored = ''; get title() { return this.stored } set title(text) { this.stored = text } }
  const document = new Document()
  new Function('Document', 'document', titleScript)(Document, document)
  const shown = (title: string) => { document.title = title; return document.title }
  assert.equal(shown('DeepSeek Harness'), 'Nived Factory')
  assert.equal(shown('Compare DeepSeek Harness — DeepSeek Harness'), 'Compare DeepSeek Harness — Nived Factory')
  assert.equal(shown('Fix login — DeepSeek Harness'), 'Fix login — Nived Factory')
})
