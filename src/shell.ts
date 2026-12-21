/** Runs Factory's commands with a tools folder they can write to, because dsh's sandbox blocks the home folder where build tools keep their files. */
import { mkdirSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { SandboxBashExecutor, type Config } from '@deepseek-ai/dsh-bash-sandbox'
import type { ShellExecRequest, ShellExecSpec } from '@deepseek-ai/dsh-shell'
import type {} from '@deepseek-ai/dsh-system-prompt'

/** One folder for all projects, apart from the user's own tool files, which a sandboxed command must not change. */
export function toolsFolder(): string {
  return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'nived-factory')
}

/** Adds to a variable that may already hold the user's own options. */
const withOption = (name: string, option: string) => `${process.env[name] ?? ''} ${option}`.trim()

/** Points each build tool at the folder. Tools that follow the XDG standard, such as pip, uv and Go's build cache, need only the first group. */
export function toolVariables(folder: string): Record<string, string> {
  return {
    XDG_CACHE_HOME: join(folder, 'cache'),
    XDG_STATE_HOME: join(folder, 'state'),
    XDG_RUNTIME_DIR: join(folder, 'runtime'),
    // JavaScript
    npm_config_cache: join(folder, 'npm'),
    pnpm_config_store_dir: join(folder, 'pnpm'),
    YARN_GLOBAL_FOLDER: join(folder, 'yarn'),
    BUN_INSTALL_CACHE_DIR: join(folder, 'bun'),
    // Python
    UV_PYTHON_INSTALL_DIR: join(folder, 'uv-python'),
    // Rust
    CARGO_HOME: join(folder, 'cargo'),
    // Go
    GOPATH: join(folder, 'go'),
    // Go write-protects its downloads by default, and then nobody can delete the folder.
    GOFLAGS: withOption('GOFLAGS', '-modcacherw'),
    // Java, Kotlin and Android
    GRADLE_USER_HOME: join(folder, 'gradle'),
    // Agents that build at the same time would share Gradle's background process, which can only reach the first one's workspace.
    GRADLE_OPTS: withOption('GRADLE_OPTS', '-Dorg.gradle.daemon=false'),
    MAVEN_USER_HOME: join(folder, 'maven'),
    // shortcut: Maven splits this at spaces, so a home folder with a space in its path breaks it; use a settings.xml then.
    MAVEN_OPTS: withOption('MAVEN_OPTS', `-Dmaven.repo.local=${join(folder, 'maven', 'repository')}`),
    ANDROID_USER_HOME: join(folder, 'android'),
    // .NET
    DOTNET_CLI_HOME: join(folder, 'dotnet'),
    NUGET_PACKAGES: join(folder, 'nuget'),
    // Ruby
    BUNDLE_USER_HOME: join(folder, 'bundle'),
    BUNDLE_PATH: join(folder, 'bundle', 'gems'),
    // PHP
    COMPOSER_CACHE_DIR: join(folder, 'composer'),
    // Dart and Flutter
    PUB_CACHE: join(folder, 'pub'),
    // Docker, whose own folder also holds the user's logins.
    DOCKER_CONFIG: join(folder, 'docker'),
  }
}

/** dsh's own sandboxed shell with the folder added. Every other limit of the sandbox stays. */
export default class FactoryShell extends SandboxBashExecutor {
  static override inject = [...SandboxBashExecutor.inject, 'systemPrompt']

  constructor(ctx: Context, config: Config) {
    super(ctx, config)
    ctx.systemPrompt.section({
      name: 'nived-factory-shell',
      order: ctx.systemPrompt.getSectionOrder('TOOL_BASH') + 1,
      text: `Commands can write to \`${toolsFolder()}\`, besides the workspace. The usual package managers and build tools already keep their files there, through variables such as CARGO_HOME, GOPATH and GRADLE_USER_HOME. When another tool fails with "Read-only file system" because it wants to write in the home folder, set its own cache or home variable to a subfolder of that folder for the command. Do not change HOME.`,
    })
  }

  override resolve(request: ShellExecRequest): ShellExecSpec {
    // Created for each command, because the sandbox refuses to start when the user has deleted the folder.
    const path = toolsFolder()
    mkdirSync(join(path, 'runtime'), { recursive: true, mode: 0o700 })
    // The sandbox accepts no symlinks.
    const folder = realpathSync(path)
    const spec = super.resolve({ ...request, env: { ...toolVariables(folder), ...request.env } })
    const policy = spec.sandboxPolicy
    if (policy === undefined) return spec
    return { ...spec, sandboxPolicy: { ...policy, additionalWritableRoots: [...policy.additionalWritableRoots ?? [], folder] } }
  }
}
