/** Publishes the skills packaged in `skills/` to every agent. */
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import * as skillFilesystem from '@deepseek-ai/dsh-skill-filesystem'

export const name = 'nived-factory-skills'
export const inject = ['skills']

export function apply(ctx: Context): void {
  ctx.plugin(skillFilesystem, {
    providerName: name,
    includeDefaultRoots: false,
    bundledSkillDir: fileURLToPath(new URL('../skills', import.meta.url)),
    watch: false,
  })
}
