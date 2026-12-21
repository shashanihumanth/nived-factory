import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core'
import { css, script } from '../src/ripple.ts'

let browser: Browser
before(async () => { browser = await chromium.launch({ channel: 'chrome' }) })
after(() => browser.close())

/** The parts of dsh's new session page that the ripple relies on. */
async function open(options: BrowserContextOptions = {}): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, reducedMotion: 'no-preference', ...options })
  await page.setContent(`<style>${css}</style><script>${script}</script>
    <body style="margin:0;--dsw-alias-brand-primary:#ff0000;--dsw-alias-label-caption:#0000ff">
    <aside style="position:absolute;width:200px;height:600px">Sidebar</aside>
    <main data-phase="hero" style="position:absolute;left:200px;width:600px;height:600px;isolation:isolate">
      <canvas data-home-whale></canvas><button style="position:absolute;top:0;left:0">Send</button>
      <p style="position:absolute;top:500px;left:0;margin:0">Some words</p>
    </main>`)
  return page
}
const ripples = (page: Page) => page.locator('[data-ripple]').count()

test('a click sends a coral ring with gray ones behind it, then leaves nothing', async () => {
  const page = await open()
  assert.equal(await page.locator('[data-home-whale]').isVisible(), false)
  await page.mouse.click(500, 300)
  // Reads the drawing in the page, because a screenshot could miss the moment.
  const seen = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-ripple]')!
    const farthest = () => {
      const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let red = 0
      let blue = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]! < 40) continue
        const distance = Math.hypot(i / 4 % width - 300, Math.floor(i / 4 / width) - 300)
        if (data[i]! > data[i + 2]!) red = Math.max(red, distance)
        else blue = Math.max(blue, distance)
      }
      return { red, blue }
    }
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
    await wait(300)
    const early = farthest()
    await wait(300)
    return { early, late: farthest() }
  })
  assert.ok(seen.early.red > 0 && seen.late.red > seen.early.red, JSON.stringify(seen))
  assert.ok(seen.late.blue > 0 && seen.late.blue < seen.late.red, JSON.stringify(seen))
  await page.locator('[data-ripple]').waitFor({ state: 'detached', timeout: 10_000 })
  await page.mouse.click(500, 300)
  assert.equal(await ripples(page), 1)
  await page.close()
})

test('clicks on controls, the sidebar and selected text do nothing', async () => {
  const page = await open()
  await page.mouse.click(210, 10)
  await page.mouse.click(100, 300)
  await page.mouse.dblclick(215, 508)
  assert.notEqual(await page.evaluate(() => String(getSelection())), '')
  // The first of the two clicks selects nothing yet, so only the second one is ignored.
  await page.locator('[data-ripple]').waitFor({ state: 'detached', timeout: 10_000 })
  await page.mouse.click(210, 10)
  assert.equal(await ripples(page), 0)
  await page.close()
})

test('stops when a conversation opens', async () => {
  const page = await open()
  await page.mouse.click(500, 300)
  await page.evaluate(() => document.querySelector('[data-home-whale]')!.remove())
  await page.locator('[data-ripple]').waitFor({ state: 'detached', timeout: 1000 })
  await page.mouse.click(500, 300)
  assert.equal(await ripples(page), 0)
  await page.close()
})

test('a click that closes a menu does nothing else', async () => {
  const page = await open()
  await page.evaluate(() => {
    const menu = document.createElement('div')
    menu.dataset.menuMaterial = ''
    document.body.append(menu)
    document.addEventListener('pointerdown', () => menu.remove(), true)
  })
  await page.mouse.click(500, 300)
  assert.equal(await ripples(page), 0)
  await page.mouse.click(500, 300)
  assert.equal(await ripples(page), 1)
  await page.close()
})

test('does nothing for people who ask for less motion or high contrast', async () => {
  for (const options of [{ reducedMotion: 'reduce' }, { forcedColors: 'active' }] as const) {
    const page = await open(options)
    await page.mouse.click(500, 300)
    assert.equal(await ripples(page), 0)
    await page.close()
  }
})
