/** Declares the Factory preset: everything Standard mode has, plus this plugin's skills, prompts and hooks. */
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import AgentPreset, { type Config as PresetConfig } from '@deepseek-ai/dsh-agent-preset'

export const name = 'nived-factory-preset'
export const inject = ['agentPresets', 'loader']

/** Plugin rows that only Factory sessions get. Scoped skills, prompts and hooks are added here. */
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
]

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
    plugins: [...structuredClone(plugins), ...factoryPlugins],
  })
}
