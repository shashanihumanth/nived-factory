import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core'
import { css, lines, script } from '../src/running.ts'

let browser: Browser
before(async () => { browser = await chromium.launch({ channel: 'chrome' }) })
after(() => browser.close())

/** The row dsh shows while an agent works. dsh adds it, so the page starts without it. */
async function open(label = 'Deep diving', options: BrowserContextOptions = {}): Promise<Page> {
  const page = await browser.newPage({ reducedMotion: 'no-preference', ...options })
  await page.clock.install()
  await page.setContent(`<style>${css}</style><script>${script}</script><body></body>`)
  await page.evaluate((label) => {
    document.body.innerHTML = `<p>Deep diving is a sport</p><div data-chat-running>
      <span role="status">${label}</span><span aria-hidden="true"></span>
      <span><span id="icon" aria-hidden="true"><span>whale</span><svg viewBox="0 0 16 16"></svg></span>
        <span id="text" data-shimmer="true"><span id="base">${label} for 1s ···</span><span aria-hidden="true"><span id="copy" data-shimmer-text="${label} for 1s ···"></span></span></span>
      </span></div>`
  }, label)
  return page
}
/** Writes the text as dsh does every second, and reads what is there before the next drawing. */
const tick = (page: Page, seconds: number) => page.evaluate(async (label) => {
  document.querySelector('#base')!.firstChild!.nodeValue = label
  document.querySelector('#copy')!.setAttribute('data-shimmer-text', label)
  await Promise.resolve()
  return [document.querySelector('#base')!.textContent, document.querySelector('#copy')!.getAttribute('data-shimmer-text')]
}, `Deep diving for ${seconds}s ···`)

test('shows one of our lines with the running time, and changes it after a while', async () => {
  const page = await open()
  const line = async (seconds: number) => {
    const [text, copy] = await tick(page, seconds)
    assert.equal(copy, text)
    const [, line, time] = /^(.+) for (\d+)s ···$/.exec(text!)!
    assert.ok(lines.includes(line!), text!)
    assert.equal(Number(time), seconds)
    return line
  }
  let current = await line(2)
  assert.equal(await line(3), current)
  for (let round = 0; round < 20; round++) {
    await page.clock.fastForward(21_000)
    const next = await line(4)
    assert.notEqual(next, current)
    current = next
  }
  assert.equal(await page.locator('p').textContent(), 'Deep diving is a sport')
  await page.close()
})

test('screen readers get a plain status', async () => {
  const page = await open()
  assert.equal(await page.locator('[role=status]').textContent(), 'Working')
  assert.equal(await page.locator('#text').getAttribute('aria-hidden'), 'true')
  await page.close()
})

test('other languages keep the text of dsh', async () => {
  const page = await open('深度求索中')
  assert.equal(await page.locator('#base').textContent(), '深度求索中 for 1s ···')
  assert.equal(await page.locator('[role=status]').textContent(), '深度求索中')
  assert.equal(await page.locator('#text').getAttribute('aria-hidden'), null)
  await page.close()
})

test('our character replaces the whale, and moves only for people who allow it', async () => {
  for (const [options, moves] of [[{}, true], [{ reducedMotion: 'reduce' }, false], [{ forcedColors: 'active' }, false]] as const) {
    const page = await open(undefined, options)
    assert.equal(await page.locator('#icon svg').isVisible(), false)
    const image = await page.locator('#icon').evaluate(icon => decodeURIComponent(getComputedStyle(icon).backgroundImage))
    assert.match(image, /at work/)
    assert.equal(image.includes('@keyframes'), moves)
    await page.close()
  }
})
