/** Declares the Factory preset: everything Standard mode has, plus this plugin's skills, prompts, tools and hooks. */
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import AgentPreset, { type Config as PresetConfig } from '@deepseek-ai/dsh-agent-preset'

export const name = 'nived-factory-preset'
export const inject = ['agentPresets', 'loader']

/** Plugin rows that only Factory sessions get. Scoped skills, prompts, tools and hooks are added here. */
const factoryPlugins: PresetConfig['plugins'] = [
  {
    id: 'nived-factory-skills',
    name: '@deepseek-ai/dsh-skill-filesystem',
    config: {
      providerName: 'nived-factory-skills',
      includeDefaultRoots: false,
      bundledSkillDir: fileURLToPath(new URL('../skills', import.meta.url)),
      watch: false,
    },
  },
  { id: 'nived-factory-pipeline', name: 'nived-factory/pipeline' },
  { id: 'nived-factory-skill-reminder', name: 'nived-factory/skill-reminder' },
  { id: 'nived-factory-screenshot', name: 'nived-factory/screenshot' },
  { id: 'nived-factory-impeccable-engine', name: 'nived-factory/impeccable-engine' },
]

/** Settings that the packaged skills need on Standard's own rows. */
const skillSettings: Record<string, object> = {
  // Impeccable's description is longer than the 500 characters dsh shows the model by default.
  'tool-skill': { catalogDescriptionMaxLength: 1024 },
  // Wayfinder starts subagents that start their own; dsh allows one level by default.
  'tool-subagent': { maxDepth: 2 },
  'tool-subagent-fork': { maxDepth: 2 },
}

/** Copies Standard's rows, including those inside groups, with `skillSettings` applied. */
function withSkillSettings(rows: PresetConfig['plugins']): PresetConfig['plugins'] {
  return rows.map((row) => {
    if (Array.isArray(row.config)) return { ...row, config: withSkillSettings(row.config) }
    const settings = skillSettings[row.id ?? '']
    // A value set in Standard wins.
    return settings === undefined ? row : { ...row, config: { ...settings, ...row.config as object | undefined } }
  })
}

export async function apply(ctx: Context): Promise<void> {
  // Read Standard from the running profile, so dsh updates and user changes to it reach Factory on restart.
  const standard = [...ctx.loader.entries()].find(entry => entry.options.id === 'preset-standard')
  const plugins = (standard?.options.config as Partial<PresetConfig> | undefined)?.plugins
  if (plugins === undefined) throw new Error('The Factory preset needs the Standard preset, which this profile does not have.')
  await ctx.plugin(AgentPreset, {
    id: 'factory',
    name: 'Factory',
    description: 'Automate the entire software development process with a human in the loop.',
    // The loader edits the rows it mounts, so Factory must not share Standard's.
    plugins: [...withSkillSettings(structuredClone(plugins)), ...factoryPlugins],
  })
}
