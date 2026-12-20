import { writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { loadShell, run, temporaryFolder } from './shell-harness.ts'
const cache = temporaryFolder(); process.env.XDG_CACHE_HOME = cache
const shell = await loadShell('workspace-write')
const project = () => { const w = temporaryFolder(); writeFileSync(join(w, 'settings.gradle'), ''); writeFileSync(join(w, 'build.gradle'), 'tasks.register("out") { doLast { file("out.txt").text = "x" } }\n'); return w }
const a = run(shell, project(), 'gradle out && echo A-built && sleep 25')
await new Promise(r => setTimeout(r, 17000))
const b = await run(shell, project(), 'gradle out')
console.log('GRADLE B', b.code, b.output); console.log('GRADLE A', (await a).output)
const w = temporaryFolder(); writeFileSync(join(w, 'go.mod'), 'module app\n\ngo 1.21\n'); writeFileSync(join(w, 'main.go'), 'package main\n\nimport "rsc.io/quote"\n\nfunc main() { println(quote.Hello()) }\n')
console.log('GO', (await run(shell, w, 'go mod tidy')).code)
console.log('RM', (await run(shell, cache, 'rm -rf nived-factory/go 2>&1 | head -2')).output)
