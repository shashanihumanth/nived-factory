/** Lets the Impeccable skill work inside dsh's sandbox, where agents cannot fetch its program or start a browser of their own. */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-system-prompt'

export const name = 'nived-factory-impeccable-engine'
export const inject = ['systemPrompt']

const LAUNCHER = fileURLToPath(new URL('../skills/impeccable/scripts/impeccable', import.meta.url))

// Without this rule, agents work around a failed screenshot by turning off the browser's own protection.
const BROWSER_RULE = 'To see or capture a web page that runs on this computer, use the `screenshot` tool, also where a skill says `impeccable shot`: it needs no approval. Browsers such as Chrome cannot start inside the command sandbox. When another command that needs one fails, run the same command again with `sandbox_permissions` so that the user can approve it. Never turn off the browser\'s own sandbox, for example with `--no-sandbox`. If approval is refused or unavailable, stop trying to start a browser: do not look for a workaround, continue without it and tell the user.'

export function apply(ctx: Context): void {
  ctx.systemPrompt.section({
    name,
    order: ctx.systemPrompt.getSectionOrder('TOOL_BASH') + 1,
    text: BROWSER_RULE,
  })

  // Its update notice offers a command that installs a second copy of the skill in every dsh mode.
  process.env.IMPECCABLE_NO_UPDATE_CHECK ??= '1'
  // Until its usage question is answered it offers no designs, and the sandbox cannot save the answer. `0` turns it back on.
  process.env.IMPECCABLE_NO_TELEMETRY ??= '1'

  // The launcher downloads the version it pins, checks its checksum, and does nothing when it is already there.
  // shortcut: needs `sh`, so Windows without it gets no engine; run impeccable.cmd there if Windows is supported.
  const child = spawn('sh', [LAUNCHER, 'engine-probe'], { stdio: 'ignore' })
  const warn = (reason: string) => ctx.logger.warn(`Impeccable works without its engine: ${LAUNCHER} ${reason}`)
  child.on('error', error => warn(error.message))
  child.on('exit', code => { if (code !== 0) warn(`exited with code ${code}`) })
  child.unref()
}
