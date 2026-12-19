/** Fetches the program behind the Impeccable skill, which agents cannot do themselves inside dsh's sandbox. */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'

export const name = 'nived-factory-impeccable-engine'

const LAUNCHER = fileURLToPath(new URL('../skills/impeccable/scripts/impeccable', import.meta.url))

export function apply(ctx: Context): void {
  // Its update notice offers a command that installs a second copy of the skill in every dsh mode.
  process.env.IMPECCABLE_NO_UPDATE_CHECK ??= '1'

  // The launcher downloads the version it pins, checks its checksum, and does nothing when it is already there.
  // shortcut: needs `sh`, so Windows without it gets no engine; run impeccable.cmd there if Windows is supported.
  const child = spawn('sh', [LAUNCHER, 'engine-probe'], { stdio: 'ignore' })
  const warn = (reason: string) => ctx.logger.warn(`Impeccable works without its engine: ${LAUNCHER} ${reason}`)
  child.on('error', error => warn(error.message))
  child.on('exit', code => { if (code !== 0) warn(`exited with code ${code}`) })
  child.unref()
}
