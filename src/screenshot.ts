/** Gives agents a `screenshot` tool for pages on this computer, because no browser can start inside dsh's sandbox. */
import { isAbsolute, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-fs'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import { defineTool, ToolArgsError } from '@deepseek-ai/dsh-tools'
import { chromium, type Browser, type Page } from 'playwright-core'

export const name = 'nived-factory-screenshot'
export const inject = ['tools', 'fs']

const SIZES = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
}
type Size = keyof typeof SIZES

interface Step { action: string, target?: string, text?: string }

const ACTIONS: Record<string, { needs: ('target' | 'text')[], run: (page: Page, step: Step) => Promise<unknown> }> = {
  click: { needs: ['target'], run: (page, { target }) => page.locator(target!).click() },
  fill: { needs: ['target', 'text'], run: (page, { target, text }) => page.locator(target!).fill(text!) },
  press: { needs: ['text'], run: (page, { text }) => page.keyboard.press(text!) },
  wait_for: { needs: ['target'], run: (page, { target }) => page.locator(target!).waitFor() },
}

const STEP_TIMEOUT_MS = 10_000
const TOTAL_TIMEOUT_MS = 90_000

/** Whether an address is a web page served by this computer. */
export function isLocalPage(address: string): boolean {
  if (!URL.canParse(address)) return false
  const { protocol, hostname } = new URL(address)
  return /^https?:$/.test(protocol) && /^(?:(?:.+\.)?localhost|127\.0\.0\.1|\[::1\])$/.test(hostname)
}

/** Opens the page in a window of its own, runs the steps, and returns the image. */
async function capture(browser: Browser, url: string, size: Size, steps: readonly Step[]): Promise<{ image: Buffer, status: number }> {
  const context = await browser.newContext({ viewport: SIZES[size], acceptDownloads: false })
  context.setDefaultTimeout(STEP_TIMEOUT_MS)
  const page = await context.newPage()
  const response = await page.goto(url, { timeout: 30_000 })
  // Pages that keep a request open never become idle, and are captured as they are.
  const settle = () => page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
  const checkAddress = () => {
    if (!isLocalPage(page.url())) throw new Error(`The page moved to ${page.url()}, which is not on this computer.`)
  }
  await settle()
  for (const [index, step] of steps.entries()) {
    checkAddress()
    await ACTIONS[step.action]!.run(page, step).catch((error: Error) => {
      throw new Error(`Step ${index + 1} (${step.action}) failed at ${size} size: ${error.message}`)
    })
  }
  if (steps.length > 0) await settle()
  checkAddress()
  const image = await page.screenshot({ animations: 'disabled' })
  await context.close()
  return { image, status: response?.status() ?? 0 }
}

export function apply(ctx: Context): void {
  ctx.tools.register(defineTool({
    name: 'screenshot',
    description: 'Take screenshots of a web page that runs on this computer, at desktop (1440x900) and mobile (390x844) size. '
      + 'It needs no approval. Start the app first, with test data only. Each size opens the page anew and repeats the steps, '
      + 'so a step that saves something saves it once for each size.',
    parameters: {
      url: { type: 'string', required: true, description: 'Address on localhost, 127.0.0.1 or [::1], such as http://127.0.0.1:3000/' },
      folder: { type: 'string', required: true, description: 'Absolute path of the folder for desktop.png and mobile.png. It must be a folder you can write to. Existing images are replaced.' },
      steps: {
        type: 'array',
        description: 'What to do on the page before the screenshot, in order. Leave it out to capture the page as it opens.',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            action: { type: 'string', required: true, enum: Object.keys(ACTIONS) },
            target: { type: 'string', description: 'For click, fill and wait_for: a Playwright selector that matches one element, such as `#title`, `text=Save` or `role=button[name="New Task"]`.' },
            text: { type: 'string', description: 'For fill: the text to enter. For press: a key, such as `n`, `Enter` or `Control+K`.' },
          },
        },
      },
      sizes: { type: 'array', items: { type: 'string', enum: Object.keys(SIZES) }, description: 'Leave it out for both. Choose one when the steps differ by size, such as opening a mobile menu.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'number', required: true, description: 'HTTP status of the page.' },
          files: { type: 'array', required: true, items: { type: 'string' } },
        },
      },
      render: (_args, { status, files }) => [{ type: 'text', text: `The page answered with HTTP status ${status}. Saved:\n${files.join('\n')}` }],
    },
    async execute({ url, folder, steps = [], sizes }, exec) {
      const problems: string[] = []
      if (!isLocalPage(url)) problems.push('url must be an http or https address on localhost, 127.0.0.1 or [::1]')
      if (!isAbsolute(folder)) problems.push('folder must be an absolute path')
      for (const [index, step] of steps.entries()) {
        for (const field of ACTIONS[step.action]!.needs) {
          if (step[field] === undefined) problems.push(`step ${index + 1} (${step.action}) needs ${field}`)
        }
      }
      if (problems.length > 0) throw new ToolArgsError(problems)

      const signal = AbortSignal.any([exec.signal, AbortSignal.timeout(TOTAL_TIMEOUT_MS)])
      // Playwright turns Chrome's own sandbox off unless told otherwise.
      const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true })
      const close = () => void browser.close().catch(() => {})
      signal.addEventListener('abort', close)
      try {
        signal.throwIfAborted()
        // The session's own sandbox decides where the images may go, as it does for the `write` tool.
        const policy = ctx.get('sandboxPolicy')?.resolve(exec.agent ? { session: exec.agent.session } : {})
        const files: string[] = []
        let status = 0
        for (const size of new Set((sizes?.length ? sizes : Object.keys(SIZES)) as Size[])) {
          const result = await capture(browser, url, size, steps)
          status = result.status
          const target = await ctx.fs.resolve(join(folder, `${size}.png`), { signal })
          await ctx.fs.writeBytes(target, result.image, undefined, signal, policy)
          files.push(target.displayPath)
        }
        return { status, files }
      } catch (error) {
        // Closing the browser makes the running step fail with an unrelated message.
        signal.throwIfAborted()
        throw error
      } finally {
        signal.removeEventListener('abort', close)
        await browser.close()
      }
    },
  }))
}
