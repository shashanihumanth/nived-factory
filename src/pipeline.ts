/** Adds Factory's own delivery rules around the packaged skills, whose text stays as their authors publish it. */
import { readdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-system-prompt'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'nived-factory-pipeline': { kind: 'nived-factory-pipeline', form: 'instructions' }
  }
}

export const name = 'nived-factory-pipeline'
export const inject = ['agents', 'systemPrompt']

const DIR = fileURLToPath(new URL('../pipeline', import.meta.url))

/** Skills that end with a stop, so that the user decides when and where building starts. */
const PLANNING_SKILLS = new Set([
  'setup-matt-pocock-skills', 'grill-me', 'grill-with-docs', 'to-spec', 'to-tickets', 'triage', 'wayfinder',
  'improve-codebase-architecture',
])

const read = (file: string) => readFileSync(`${DIR}/${file}`, 'utf8').trim()
// Agents read the other files themselves, and need to know where this package is installed.
const withPaths = (text: string) => text.replaceAll('{{dir}}', DIR)

/** Factory's rules by skill name: one file in `pipeline/skills` for each skill that has any. */
function loadSkillRules(): Map<string, string> {
  return new Map(readdirSync(`${DIR}/skills`).map((file) => {
    const skill = basename(file, '.md')
    const rules = read(`skills/${file}`)
    return [skill, withPaths(PLANNING_SKILLS.has(skill) ? `${read('stop.md')}\n\n${rules}` : rules)]
  }))
}

export function apply(ctx: Context): void {
  const skillRules = loadSkillRules()
  const safety = withPaths(read('safety.md'))
  const delivery = `${withPaths(read('delivery.md'))}\n\n${safety}`
  ctx.systemPrompt.section({
    name,
    order: ctx.systemPrompt.getSectionOrder('TOOL_SUBAGENT') + 1,
    // Subagents work from the brief they are given, and leave merging to the agent that started them.
    text: ({ session }) => (session?.header.delegationDepth ?? 0) > 0 ? safety : delivery,
    interpolate: false,
  })

  // Prepended so that the rules come after the skill the user invoked and win where the two differ.
  ctx.on('agent/pre-step', async (_event, next) => {
    const decision = await next()
    if (decision.kind === 'reject') return decision
    const additions = decision.messages.flatMap(({ source }) => {
      if (source.kind !== 'skill-invocation') return []
      const rules = skillRules.get(source.name)
      if (rules === undefined) return []
      return [createUserMessage({
        content: [{ type: 'text', text: `<factory-rules skill="${source.name}">\n${rules}\n</factory-rules>` }],
        source: { kind: name, form: 'instructions' },
      })]
    })
    return additions.length === 0 ? decision : { ...decision, messages: [...decision.messages, ...additions] }
  }, { prepend: true })
}
