/** Greets the user by first name on the new session page, in place of dsh's logo, headline and preview badge. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { userInfo } from 'node:os'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-deepseek-account'
import accountManifest from '@deepseek-ai/dsh-deepseek-account/package.json' with { type: 'json' }

const font = readFileSync(new URL('../brand/newsreader.woff2', import.meta.url), 'base64')

/** The line that holds dsh's logo and headline. Side chats have one too, and keep it. */
const HEADLINE = 'html body [data-conversation-variant=main][data-content-phase=hero] '
  + 'div:has(>span>[data-slot="conversation.hero.brand.mark"])'

const firstWord = (name: string) => name.trim().split(/\s+/)[0]!

/** Escapes all but letters and digits, so no name can end the CSS string or the page's style element. */
const cssText = (text: string) => text.replace(/[^\p{L}\p{M}\p{N}]/gu, character => `\\${character.codePointAt(0)!.toString(16)} `)

export function css(name: string): string {
  // Joined by no-break spaces, so a narrow page breaks the line before the name.
  const question = 'What’s\u00a0up\u00a0next'
  const greeting = name ? `${question}, ${firstWord(name)}?` : `${question}?`
  return [
    `@font-face{font-family:"Factory greeting";src:url(data:font/woff2;base64,${font}) format("woff2")}`,
    `${HEADLINE}{display:block;margin-bottom:20px;font:400 42px/50px "Factory greeting",serif;letter-spacing:-.02em;`
      + 'text-align:center;text-wrap:balance;overflow-wrap:anywhere}',
    `${HEADLINE}>*{display:none}`,
    `${HEADLINE}::before{content:"${cssText(greeting)}"}`,
    '@keyframes factory-greeting{from{opacity:0;transform:translateY(8px)}}',
    `@media (prefers-reduced-motion:no-preference){${HEADLINE}{animation:factory-greeting .6s cubic-bezier(.16,1,.3,1)}}`,
  ].join('')
}

/** The user's full name on this computer, or else the login name with a capital letter. */
export function computerName(platform = process.platform, run = (command: string, args: string[]) =>
  execFileSync(command, args, { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }), user = userInfo): string {
  try {
    const { username, uid } = user()
    try {
      // The fifth field starts with the full name. Office and phone numbers may follow it.
      const fullName = platform === 'linux' ? run('getent', ['passwd', String(uid)]).split(':')[4]?.split(',')[0]
        : platform === 'darwin' ? run('id', ['-F']) : ''
      if (fullName?.trim()) return fullName.trim()
    } catch { /* No such command or no such user: the login name does. */ }
    return username.charAt(0).toUpperCase() + username.slice(1)
  } catch {
    // Some containers run as a user without a name.
    return ''
  }
}

/** Follows the DeepSeek account. The returned function gives the name to greet: the account's, or else the computer's. */
export function followName(ctx: Context, fallback = computerName()): () => string {
  let accountName = ''
  let refresh = () => {}
  ctx.inject(['deepseekAccount'], (ctx) => {
    const account = ctx.deepseekAccount
    let signedIn = false
    refresh = () => {
      if (!signedIn || accountName) return
      account.getProfile({
        version: accountManifest.version, locale: 'en', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
      }).then((profile) => {
        if (signedIn && profile?.status === 'ready') accountName = profile.value.name?.trim() ?? ''
      }).catch((error: unknown) => { ctx.logger.warn(`Greeting without the DeepSeek name: ${error}`) })
    }
    ctx.effect(() => {
      const stop = new AbortController()
      void (async () => {
        for await (const { type, state } of account.watch(stop.signal)) {
          signedIn = state.status === 'credential-stored'
          if (!signedIn || type === 'credentials-changed') accountName = ''
          refresh()
        }
      })().catch((error: unknown) => { ctx.logger.warn(`Greeting without the DeepSeek name: ${error}`) })
      return () => {
        stop.abort()
        signedIn = false
        accountName = ''
      }
    })
  })
  return () => {
    // Tries again after a failed read, for the next time the page loads.
    refresh()
    return accountName || fallback
  }
}
