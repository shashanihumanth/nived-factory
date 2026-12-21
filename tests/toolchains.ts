/**
 * Builds a small project with a downloaded dependency in each language, inside dsh's sandbox.
 * Languages that are not installed are skipped, unless REQUIRE_ALL_TOOLCHAINS is set.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { after, describe, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { loadShell, run, temporaryFolder } from './shell-harness.ts'

const root = temporaryFolder()
process.env.XDG_CACHE_HOME = root
// Also proves that the user can delete the tools folder.
after(() => rmSync(root, { recursive: true }))

interface Project { program: string, command: string, files?: Record<string, string> }

const PACKAGE_JSON = { 'package.json': '{"name":"app","version":"1.0.0","dependencies":{"is-odd":"3.0.1"}}' }
const USE_PACKAGE = 'node -e \'if (!require("is-odd")(3)) process.exit(1)\''
const MAIN_JAVA = 'public class Main { public static void main(String[] a) { System.out.println(org.slf4j.LoggerFactory.class); } }'

const projects: Record<string, Project> = {
  npm: { program: 'npm', files: PACKAGE_JSON, command: `npm install && ${USE_PACKAGE}` },
  pnpm: { program: 'pnpm', files: PACKAGE_JSON, command: `pnpm install && ${USE_PACKAGE}` },
  Yarn: { program: 'yarn', files: PACKAGE_JSON, command: `yarn install && ${USE_PACKAGE}` },
  pip: { program: 'python3', command: 'python3 -m venv env && env/bin/pip install six && env/bin/python -c "import six"' },
  uv: { program: 'uv', command: 'uv venv env && uv pip install --python env six && env/bin/python -c "import six"' },
  Rust: {
    program: 'cargo',
    files: {
      'Cargo.toml': '[package]\nname = "app"\nversion = "0.1.0"\nedition = "2021"\n[dependencies]\nitoa = "1"\n',
      'src/main.rs': 'fn main() { println!("{}", itoa::Buffer::new().format(1)); }',
    },
    command: 'cargo run',
  },
  Go: {
    program: 'go',
    files: {
      'go.mod': 'module app\n\ngo 1.21\n',
      'main.go': 'package main\n\nimport "rsc.io/quote"\n\nfunc main() { println(quote.Hello()) }\n',
    },
    command: 'go mod tidy && go run .',
  },
  Docker: {
    program: 'docker',
    files: { Dockerfile: 'FROM scratch\nCOPY Dockerfile /copied\n' },
    // Writes the result to a folder, so that no image stays behind.
    command: 'docker build --output out . && test -f out/copied',
  },
  Maven: {
    program: 'mvn',
    files: {
      'pom.xml': '<project><modelVersion>4.0.0</modelVersion><groupId>app</groupId><artifactId>app</artifactId><version>1</version>'
        + '<properties><maven.compiler.release>17</maven.compiler.release><project.build.sourceEncoding>UTF-8</project.build.sourceEncoding></properties>'
        + '<dependencies><dependency><groupId>org.slf4j</groupId><artifactId>slf4j-api</artifactId><version>2.0.16</version></dependency></dependencies></project>',
      'src/main/java/Main.java': MAIN_JAVA,
    },
    command: 'mvn --batch-mode --no-transfer-progress package',
  },
  Gradle: {
    program: 'gradle',
    files: {
      'settings.gradle': '',
      'build.gradle': 'plugins { id "java" }\nrepositories { mavenCentral() }\ndependencies { implementation "org.slf4j:slf4j-api:2.0.16" }\n',
      'src/main/java/Main.java': MAIN_JAVA,
    },
    command: 'gradle build',
  },
  '.NET': { program: 'dotnet', command: 'dotnet new console && dotnet add package Newtonsoft.Json && dotnet run' },
  Ruby: {
    program: 'bundle',
    files: { Gemfile: 'source "https://rubygems.org"\ngem "rainbow"\n' },
    command: 'bundle install && bundle exec ruby -e \'require "rainbow"\'',
  },
  PHP: { program: 'composer', files: { 'composer.json': '{"require":{"psr/log":"^3"}}' }, command: 'composer install && test -d vendor/psr/log' },
}

/** Creates a workspace with the given files. */
function createWorkspace(files: Record<string, string> = {}): string {
  const workspace = mkdtempSync(join(root, 'workspace-'))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(workspace, path)), { recursive: true })
    writeFileSync(join(workspace, path), text)
  }
  return workspace
}

const installed = (program: string) => spawnSync('sh', ['-c', `command -v ${program}`]).status === 0
const skipWithout = (program: string) =>
  !process.env.REQUIRE_ALL_TOOLCHAINS && !installed(program) && `${program} is not installed`

describe('builds inside the sandbox', { concurrency: 4 }, () => {
  for (const [language, { program, command, files }] of Object.entries(projects)) {
    test(language, { skip: skipWithout(program), timeout: 240_000 }, async () => {
      const { code, output } = await run(await loadShell('workspace-write'), createWorkspace(files), command)
      assert.equal(code, 0, output)
      assert.doesNotMatch(output, /read-only file system|EROFS/i)
    })
  }

  test('Gradle for two agents at once', { skip: skipWithout('gradle'), timeout: 240_000 }, async () => {
    const shell = await loadShell('workspace-write')
    const files = { 'settings.gradle': '', 'build.gradle': 'tasks.register("write") { doLast { file("done").text = "" } }\n' }
    const first = createWorkspace(files)
    const running = run(shell, first, 'gradle write && sleep 15')
    while (!existsSync(join(first, 'done'))) await delay(200)
    // Time for a background process to become idle, and so free for the next build.
    await delay(2_000)
    const second = await run(shell, createWorkspace(files), 'gradle write')
    assert.equal(second.code, 0, second.output)
    assert.equal((await running).code, 0)
  })
})
