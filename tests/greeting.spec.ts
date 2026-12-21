import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { after, before, test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { type Browser, chromium } from 'playwright-core'
import { computerName, css, followName } from '../src/greeting.ts'

const user = (username: string) => (() => ({ username, uid: 1000 })) as never
const gone = () => { throw new Error('not found') }

test('takes the full name of the computer user, or else the login name', () => {
  const passwd = (fullName: string) => () => `ada:x:1000:1000:${fullName}:/home/ada:/bin/bash\n`
  assert.equal(computerName('linux', passwd('Ada Lovelace,Room 1,,'), user('ada')), 'Ada Lovelace')
  assert.equal(computerName('linux', passwd(',,,'), user('ada')), 'Ada')
  assert.equal(computerName('linux', gone, user('ada')), 'Ada')
  assert.equal(computerName('darwin', () => 'Ada Lovelace\n', user('ada')), 'Ada Lovelace')
  assert.equal(computerName('win32', gone, user('ada')), 'Ada')
  assert.equal(computerName('linux', gone, gone as never), '')
})

/** Stands in for dsh's account service. */
class Account {
  state = 'signed-out'
  profile: unknown = null
  wake = () => {}
  change(state: string, profile: unknown) {
    this.state = state
    this.profile = profile
    this.wake()
    return setImmediate()
  }
  async getProfile() { return this.profile }
  async* watch(signal: AbortSignal) {
    let type = 'snapshot'
    while (!signal.aborted) {
      yield { type, state: { status: this.state } }
      await new Promise<void>((resolve) => { this.wake = resolve })
      type = 'credentials-changed'
    }
  }
}

test('prefers the name of the DeepSeek account while signed in', async () => {
  const ready = (name: string | null) => ({ status: 'ready', value: { name } })
  const ctx = new Context()
  const nameNow = followName(ctx, 'Ada')
  assert.equal(nameNow(), 'Ada')

  const account = new Account()
  ctx.provide('deepseekAccount', account as never)
  await setImmediate()
  assert.equal(nameNow(), 'Ada')
  await account.change('credential-stored', ready('Grace Hopper'))
  assert.equal(nameNow(), 'Grace Hopper')
  await account.change('credential-stored', ready(null))
  assert.equal(nameNow(), 'Ada', 'an account without a name')
  await account.change('credential-stored', { status: 'failed' })
  assert.equal(nameNow(), 'Ada', 'the account could not be read')
  account.profile = ready('Grace Hopper')
  nameNow()
  await setImmediate()
  assert.equal(nameNow(), 'Grace Hopper', 'read again after the failure')
  await account.change('signed-out', null)
  assert.equal(nameNow(), 'Ada')
})

let browser: Browser
before(async () => { browser = await chromium.launch({ channel: 'chrome' }) })
after(() => browser.close())

const page = (style: string, variant = 'main') => `<style>${style}</style>
  <div data-conversation-variant="${variant}" data-content-phase="hero"><div id="headline">
    <span><i data-slot="conversation.hero.brand.mark">logo</i></span><span><span>Into the Unknown</span><span>Preview</span></span>
  </div></div>`

test('shows only the greeting, whatever the name holds', async () => {
  const tab = await browser.newPage()
  const shown = async (name: string, variant?: string) => {
    await tab.setContent(page(css(name), variant))
    return tab.evaluate(() => {
      const headline = document.querySelector<HTMLElement>('#headline')!
      return [headline.innerText.trim(), getComputedStyle(headline, '::before').content]
    })
  }
  assert.deepEqual(await shown('Ada Lovelace'), ['', '"What’s up next, Ada?"'])
  assert.deepEqual(await shown('小鲸'), ['', '"What’s up next, 小鲸?"'])
  assert.deepEqual(await shown(''), ['', '"What’s up next?"'])
  assert.deepEqual(await shown('"}</style><script>document.title="broken"</script>'),
    ['', String.raw`"What’s up next, \"}</style><script>document.title=\"broken\"</script>?"`])
  assert.equal(await tab.title(), '')
  // The headline of a side chat stays.
  assert.match((await shown('Ada', 'embedded'))[0]!, /Into the Unknown/)
  assert.ok(await tab.evaluate(async () => (await document.fonts.load('42px "Factory greeting"')).length))
  await tab.close()
})
