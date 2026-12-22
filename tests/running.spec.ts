import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright-core'
import { picture, scenes } from '../src/running-scenes.ts'
import { css, script } from '../src/running.ts'

const lines = Object.keys(scenes)

let browser: Browser
before(async () => { browser = await chromium.launch({ channel: 'chrome' }) })
after(() => browser.close())

/** The row dsh shows while an agent works. dsh adds it, so the page starts without it. */
async function open(label = 'Deep diving', options: BrowserContextOptions = {}): Promise<Page> {
  const page = await browser.newPage({ reducedMotion: 'no-preference', ...options })
  await page.clock.install()
  await page.setContent(`<style>${css}</style><script>${script}</script><body></body>`)
  await page.evaluate((label) => {
    document.body.innerHTML = `<p>Deep diving is a sport</p><div id="row" data-chat-running>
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

/** The picture drawn now. */
const drawn = (page: Page) => page.locator('#icon').evaluate(icon => decodeURIComponent(getComputedStyle(icon).backgroundImage))

test('the character acts out the line beside it', async () => {
  const page = await open()
  const seen = new Set<string>()
  for (let round = 0; round < 200 && seen.size < lines.length; round++) {
    const line = (await tick(page, 2))[0]!.replace(/ for 2s ···$/, '')
    assert.equal(await drawn(page), `url("data:image/svg+xml,${picture(...scenes[line]!)}")`, line)
    seen.add(line)
    await page.clock.fastForward(21_000)
  }
  assert.equal(seen.size, lines.length)
  await page.close()
})

test('every scene is a valid picture that moves in steps', async () => {
  const page = await browser.newPage()
  for (const [line, scene] of Object.entries(scenes)) {
    assert.ok(await page.evaluate(svg => new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror') === null, picture(...scene)), line)
    // A smooth movement draws sixty times a second.
    const smooth = await page.evaluate(({ svg }) => {
      document.body.innerHTML = svg
      return document.getAnimations().filter(animation => (animation.effect as KeyframeEffect).getKeyframes().slice(0, -1).some(frame => !frame.easing.startsWith('steps'))).length
    }, { svg: picture(...scene) })
    assert.equal(smooth, 0, line)
  }
  await page.close()
})

test('screen readers get a plain status and the running time', async () => {
  const page = await open()
  assert.equal(await page.locator('[role=status]').textContent(), 'Working')
  await tick(page, 75)
  // What Chrome itself hands to a screen reader.
  const { nodes } = await (await page.context().newCDPSession(page)).send('Accessibility.getFullAXTree')
  const heard = nodes.filter(node => !node.ignored).map(node => node.name?.value as string)
  assert.ok(heard.includes('Working for 75s'))
  assert.deepEqual(heard.filter(name => lines.some(line => name?.includes(line))), [])
  await page.close()
})

test('other languages keep the text of dsh', async () => {
  const page = await open('深度求索中')
  assert.equal(await page.locator('#base').textContent(), '深度求索中 for 1s ···')
  assert.equal(await page.locator('[role=status]').textContent(), '深度求索中')
  assert.equal(await page.locator('#text').getAttribute('aria-label'), null)
  await page.close()
})

test('a change of language during a reply leaves nothing of ours behind', async () => {
  const page = await open()
  assert.ok(await page.locator('#row').getAttribute('style'))
  await page.evaluate(() => { document.querySelector('#base')!.firstChild!.nodeValue = '深度求索中 ···' })
  assert.equal(await page.locator('#base').textContent(), '深度求索中 ···')
  assert.equal(await page.locator('#text').getAttribute('aria-label'), null)
  assert.equal(await page.locator('#base').getAttribute('aria-hidden'), null)
  assert.equal(await page.locator('#row').getAttribute('style'), null)
  await page.close()
})

test('a long line stays on a narrow page', async () => {
  const page = await open()
  // dsh's own layout of the row.
  await page.addStyleTag({ content: `#row{display:flex;flex-direction:column;align-items:flex-start;width:250px;font:20px sans-serif}
    #row>span:last-child{display:inline-flex;height:28px;min-width:0}#icon{flex:none}#text{display:inline-grid;width:max-content;max-width:100%;min-width:0}` })
  const { shown, room } = await page.locator('#row').evaluate((row) => {
    document.querySelector('#base')!.firstChild!.nodeValue = 'Deep diving into quite a long line for 1h 42m 38s ···'
    const line = document.querySelector('#text')!.getBoundingClientRect()
    return { shown: line.right, room: row.getBoundingClientRect().right }
  })
  assert.ok(shown <= room, `${shown} > ${room}`)
  await page.close()
})

test('our character replaces the whale, and moves only for people who allow it', async () => {
  for (const [options, moves] of [[{}, true], [{ reducedMotion: 'reduce' }, false], [{ forcedColors: 'active' }, false]] as const) {
    const page = await open(undefined, options)
    assert.equal(await page.locator('#icon svg').isVisible(), false)
    const image = await drawn(page)
    assert.match(image, /<svg/)
    assert.equal(image.includes('@keyframes'), moves)
    await page.close()
  }
})
