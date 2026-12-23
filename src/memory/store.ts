/** Memory files on disk: one Markdown file per memory and a `MEMORY.md` index for each scope, kept in step on every change. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { findSecret } from './secrets.ts'

export const SCOPES = ['project', 'user'] as const
export const TYPES = ['user', 'feedback', 'project', 'reference'] as const
export type Scope = typeof SCOPES[number]
export type MemoryType = typeof TYPES[number]

export interface Memory {
  scope: Scope
  name: string
  type: MemoryType
  description: string
  body: string
}

export const LIMITS = { indexLines: 200, indexBytes: 25_000, fileBytes: 4_096, descriptionLength: 200 }
/** From this share of a scope's limits, the reviewer folds new facts into existing memories instead of adding. */
export const NEARLY_FULL = 0.8
const INDEX = 'MEMORY.md'
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** A refused change. Its message is written for the agent, which can correct the call. */
export class MemoryError extends Error {}

/**
 * The folder that names a project: the main checkout of a git repository, so that its worktrees share one memory,
 * or the folder itself outside git.
 */
export function projectRoot(cwd: string): string {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5_000 }).trim()
    // A bare repository has no `.git` folder: the common folder is the repository itself.
    return basename(common) === '.git' ? dirname(common) : common
  } catch {
    return cwd
  }
}

/** A folder name for a path, readable and without separators, in the style of dsh's own session folders. */
export function projectKey(path: string): string {
  const slug = path.replace(/^[/\\]+/, '').replace(/[/\\:]/g, '-').replace(/[^A-Za-z0-9._-]/g, char => `~${char.codePointAt(0)!.toString(16).padStart(4, '0')}`)
  return `--${slug.slice(0, 247)}--`
}

const indexLine = ({ name, type, description }: Memory) => `- [${name}](${name}.md) (${type}) — ${description}`

function render({ name, type, description, body }: Memory): string {
  return `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\nmetadata:\n  type: ${type}\n---\n\n${body.trim()}\n`
}

/** Reads a memory file, or returns undefined for a file that is not one, such as a note someone left in the folder. */
export function parse(scope: Scope, text: string): Memory | undefined {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text)
  if (match === null) return undefined
  const field = (key: string) => {
    const value = new RegExp(`^\\s*${key}:\\s*(.*)$`, 'm').exec(match[1]!)?.[1]?.trim()
    if (value === undefined || !value.startsWith('"')) return value?.replace(/^'(.*)'$/, '$1')
    try { return JSON.parse(value) as string } catch { return value.slice(1, -1) }
  }
  const name = field('name')
  const type = field('type') as MemoryType | undefined
  if (name === undefined || !NAME.test(name) || type === undefined || !TYPES.includes(type)) return undefined
  return { scope, name, type, description: field('description') ?? '', body: match[2]!.trim() }
}

export class MemoryStore {
  readonly #roots = new Map<string, string>()
  readonly #watchers = new Set<(folder: string) => void>()
  readonly root: string

  /** @param root - the folder that holds every scope, under dsh's data folder. */
  constructor(root: string) {
    this.root = root
  }

  /** The folder of a scope, as seen from a chat's working folder. A chat without one has no project memory. */
  folder(scope: Scope, cwd: string | undefined): string | undefined {
    if (scope === 'user') return join(this.root, 'user')
    return cwd === undefined ? undefined : join(this.root, 'projects', projectKey(this.project(cwd)))
  }

  /** The project's own folder, for a chat that works in `cwd`. */
  project(cwd: string): string {
    let project = this.#roots.get(cwd)
    if (project === undefined) this.#roots.set(cwd, project = projectRoot(cwd))
    return project
  }

  /** Calls `listener` with a scope's folder after each change made through this store. Returns a function that stops it. */
  watch(listener: (folder: string) => void): () => void {
    this.#watchers.add(listener)
    return () => { this.#watchers.delete(listener) }
  }

  /** When a memory last changed, or 0 when its file has just gone. */
  changedAt(scope: Scope, cwd: string | undefined, name: string): number {
    return statSync(join(this.folder(scope, cwd)!, `${name}.md`), { throwIfNoEntry: false })?.mtimeMs ?? 0
  }

  list(scope: Scope, cwd: string | undefined): Memory[] {
    const folder = this.folder(scope, cwd)
    if (folder === undefined) return []
    let files: string[]
    try { files = readdirSync(folder) } catch { return [] }
    return files.filter(file => file.endsWith('.md') && file !== INDEX).sort().flatMap((file) => {
      try {
        const memory = parse(scope, readFileSync(join(folder, file), 'utf8'))
        // The name decides the file; a file renamed by hand would never be found again.
        return memory !== undefined && `${memory.name}.md` === file ? [memory] : []
      } catch {
        return []
      }
    })
  }

  /** Every memory of both scopes. */
  all(cwd: string | undefined): Memory[] {
    return SCOPES.flatMap(scope => this.list(scope, cwd))
  }

  get(scope: Scope, cwd: string | undefined, name: string): Memory | undefined {
    return this.list(scope, cwd).find(memory => memory.name === name)
  }

  /** The index lines of a scope, as `MEMORY.md` holds them. */
  index(scope: Scope, cwd: string | undefined): string {
    return this.list(scope, cwd).map(indexLine).join('\n')
  }

  /** How full the fuller of the index's two limits is, from 0 to 1. */
  fullness(scope: Scope, cwd: string | undefined): number {
    const memories = this.list(scope, cwd)
    const bytes = Buffer.byteLength(memories.map(indexLine).join('\n'))
    return Math.max(memories.length / LIMITS.indexLines, bytes / LIMITS.indexBytes)
  }

  save(cwd: string | undefined, memory: Memory): Memory {
    const clean = this.#check(memory)
    const existing = this.list(clean.scope, cwd)
    if (existing.some(({ name }) => name === clean.name)) {
      throw new MemoryError(`A ${clean.scope} memory named "${clean.name}" exists. Read it and update it instead.`)
    }
    const same = existing.find(({ description }) => description.toLowerCase() === clean.description.toLowerCase())
    if (same !== undefined) throw new MemoryError(`The ${clean.scope} memory "${same.name}" has the same description. Update it instead.`)
    this.#write(cwd, clean, [...existing, clean])
    return clean
  }

  update(cwd: string | undefined, scope: Scope, name: string, changes: Partial<Pick<Memory, 'type' | 'description' | 'body'>>): Memory {
    const existing = this.list(scope, cwd)
    const current = existing.find(memory => memory.name === name)
    if (current === undefined) throw new MemoryError(`There is no ${scope} memory named "${name}".`)
    const next = this.#check({ ...current, ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) })
    this.#write(cwd, next, existing.map(memory => memory.name === name ? next : memory))
    return next
  }

  /** Returns the memory it deleted. */
  delete(cwd: string | undefined, scope: Scope, name: string): Memory {
    const existing = this.list(scope, cwd)
    const deleted = existing.find(memory => memory.name === name)
    if (deleted === undefined) throw new MemoryError(`There is no ${scope} memory named "${name}".`)
    const folder = this.folder(scope, cwd)!
    rmSync(join(folder, `${name}.md`))
    this.#writeIndex(folder, existing.filter(memory => memory !== deleted))
    return deleted
  }

  #check(memory: Memory): Memory {
    const clean = { ...memory, name: memory.name.trim(), description: memory.description.trim().replace(/\s+/g, ' '), body: memory.body.trim() }
    const problems: string[] = []
    if (!SCOPES.includes(clean.scope)) problems.push(`scope must be one of ${SCOPES.join(', ')}`)
    if (!TYPES.includes(clean.type)) problems.push(`type must be one of ${TYPES.join(', ')}`)
    if (!NAME.test(clean.name) || clean.name.length > 64) problems.push('name must be lowercase words joined by hyphens, at most 64 characters, such as "deploy-steps"')
    if (clean.description === '') problems.push('description must not be empty')
    if (clean.description.length > LIMITS.descriptionLength) problems.push(`description must be one line of at most ${LIMITS.descriptionLength} characters`)
    if (clean.body === '') problems.push('body must not be empty')
    const size = Buffer.byteLength(render(clean))
    if (size > LIMITS.fileBytes) problems.push(`the memory is ${size} bytes, more than the ${LIMITS.fileBytes} allowed: keep only what a later session needs, or split it`)
    if (problems.length > 0) throw new MemoryError(`Not saved: ${problems.join('; ')}.`)
    const secret = findSecret(`${clean.name}\n${clean.description}\n${clean.body}`)
    if (secret !== undefined) throw new MemoryError(`Not saved: the text looks like it holds ${secret}. Memory never stores secrets; describe where the secret lives instead.`)
    return clean
  }

  #write(cwd: string | undefined, memory: Memory, all: Memory[]): void {
    const lines = all.map(indexLine)
    const bytes = Buffer.byteLength(lines.join('\n'))
    if (lines.length > LIMITS.indexLines || bytes > LIMITS.indexBytes) {
      throw new MemoryError(`Not saved: the ${memory.scope} memory is full (${LIMITS.indexLines} memories or ${LIMITS.indexBytes / 1000} KB of index). Merge overlapping memories with update, or delete ones that no longer hold.`)
    }
    const folder = this.folder(memory.scope, cwd)
    if (folder === undefined) throw new MemoryError('Not saved: this chat has no project folder, so it has no project memory. Use scope "user" for facts about the user.')
    mkdirSync(folder, { recursive: true })
    writeAtomic(join(folder, `${memory.name}.md`), render(memory))
    this.#writeIndex(folder, all)
  }

  #writeIndex(folder: string, all: Memory[]): void {
    writeAtomic(join(folder, INDEX), all.length === 0 ? '' : `${all.map(indexLine).sort().join('\n')}\n`)
    for (const listener of this.#watchers) listener(folder)
  }
}

/** Writes through a temporary file, so that a crash never leaves half a memory. */
function writeAtomic(path: string, text: string): void {
  const temporary = `${path}.${process.pid}.tmp`
  writeFileSync(temporary, text)
  renameSync(temporary, path)
}
