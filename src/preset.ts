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
  { id: 'nived-factory-persona', name: 'nived-factory/persona' },
  { id: 'nived-factory-pipeline', name: 'nived-factory/pipeline' },
  { id: 'nived-factory-unattended', name: 'nived-factory/unattended' },
  { id: 'nived-factory-worktree-guard', name: 'nived-factory/worktree-guard' },
  { id: 'nived-factory-skill-reminder', name: 'nived-factory/skill-reminder' },
  { id: 'nived-factory-screenshot', name: 'nived-factory/screenshot' },
  { id: 'nived-factory-impeccable-engine', name: 'nived-factory/impeccable-engine' },
  { id: 'nived-factory-design-checks', name: 'nived-factory/design-checks' },
  { id: 'nived-factory-memory-agent', name: 'nived-factory/memory-agent' },
]

/** Settings that the packaged skills and the delivery rules need on Standard's own rows. */
const rowSettings: Record<string, object> = {
  // Impeccable's description is longer than the 500 characters dsh shows the model by default.
  'tool-skill': { catalogDescriptionMaxLength: 1024 },
  // Wayfinder starts subagents that start their own; dsh allows one level by default.
  'tool-subagent': { maxDepth: 2 },
  'tool-subagent-fork': { maxDepth: 2 },
  // A question must not hold up work while the user is away; dsh waits forever by default.
  'tool-ask-user': { mode: 'timed', timeout: 120 },
}

/** Gives the bash tool a shell of its own, so that dsh's other presets keep theirs. */
function withFactoryShell(bashTool: PresetConfig['plugins'][number], shellConfig: unknown): PresetConfig['plugins'][number] {
  return {
    id: 'nived-factory-shell-group',
    name: 'cordis:group',
    group: true,
    isolate: { shell: true },
    config: [{ id: 'nived-factory-shell', name: 'nived-factory/shell', config: shellConfig }, bashTool],
  }
}

/** Copies Standard's rows, including those inside groups, with `rowSettings` and Factory's shell applied. */
function adapt(rows: PresetConfig['plugins'], shellConfig: unknown): PresetConfig['plugins'] {
  return rows.map((row) => {
    if (Array.isArray(row.config)) return { ...row, config: adapt(row.config, shellConfig) }
    // dsh has no bash on Windows.
    if (row.id === 'tool-bash' && process.platform !== 'win32') return withFactoryShell(row, shellConfig)
    const settings = rowSettings[row.id ?? '']
    // A value set in Standard wins.
    return settings === undefined ? row : { ...row, config: { ...settings, ...row.config as object | undefined } }
  })
}

export async function apply(ctx: Context): Promise<void> {
  // Read Standard from the running profile, so dsh updates and user changes to it reach Factory on restart.
  const configOf = (id: string) => [...ctx.loader.entries()].find(entry => entry.options.id === id)?.options.config
  const plugins = (configOf('preset-standard') as Partial<PresetConfig> | undefined)?.plugins
  if (plugins === undefined) throw new Error('The Factory preset needs the Standard preset, which this profile does not have.')
  await ctx.plugin(AgentPreset, {
    id: 'factory',
    name: 'Factory',
    description: 'Automate the entire software development process with a human in the loop.',
    // The loader edits the rows it mounts, so Factory must not share Standard's.
    plugins: [...adapt(structuredClone(plugins), structuredClone(configOf('bash-sandbox') ?? {})), ...factoryPlugins],
  })
}
