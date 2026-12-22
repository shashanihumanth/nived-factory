import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import * as screenshot from '../src/screenshot.ts'

const { isLocalPage } = screenshot

const page = `<title>Tasks</title><body style="margin:0;background:#fff">
<button onclick="document.body.style.background = 'rgb(255,0,0)'">Add</button><input id="title">
<a id="away" href="/away">Away</a>`
let elsewhere = ''
const server = createServer((request, response) => {
  if (request.url === '/away') return response.writeHead(302, { location: 'http://example.invalid/' }).end()
  if (request.url === '/elsewhere') return response.writeHead(302, { location: elsewhere }).end()
  if (request.url === '/hang') return
  response.writeHead(request.url === '/missing' ? 404 : 200, { 'content-type': 'text/html' }).end(page)
})
let origin = ''
before(async () => {
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
after(() => { server.closeAllConnections(); server.close() })

/** Calls the tool with files kept in memory; `deny` makes every write fail, as the sandbox does outside the workspace. */
async function call(args: object, { deny = false, signal = new AbortController().signal } = {}) {
  const ctx = new Context()
  let tool: ToolDefinition | undefined
  const files = new Map<string, Buffer>()
  const policies: unknown[] = []
  ctx.provide('tools', { register: (definition: ToolDefinition) => { tool = definition } } as never)
  ctx.provide('sandboxPolicy', { resolve: ({ session }: { session: string }) => `policy of ${session}` } as never)
  ctx.provide('fs', {
    resolve: async (path: string) => ({ displayPath: path }),
    writeBytes: async ({ displayPath }: { displayPath: string }, data: Buffer, _intent: unknown, _signal: unknown, policy: unknown) => {
      if (deny) throw new Error('outside the workspace')
      policies.push(policy)
      files.set(displayPath, data)
    },
  } as never)
  await ctx.plugin(screenshot)
  const value = await tool!.execute(args, { signal, agent: { session: 'this session' } } as never)
  return { value, files, policies }
}

/** Reads width and height from a PNG header. */
const dimensions = (png?: Buffer) => [png?.readUInt32BE(16), png?.readUInt32BE(20)]

test('accepts only web pages on this computer', () => {
  for (const url of ['http://localhost:3000/', 'https://127.0.0.1', 'http://[::1]:80/x', 'http://app.localhost/']) {
    assert.ok(isLocalPage(url), url)
  }
  for (const url of [
    'https://example.com', 'http://localhost.example.com', 'http://127.0.0.1.example.com', 'http://localhost@example.com',
    'http://192.168.1.1', 'file:///etc/passwd', 'chrome://settings', 'localhost:3000', '',
  ]) assert.ok(!isLocalPage(url), url)
})

test('saves both sizes under the policy of the session', async () => {
  const { value, files, policies } = await call({ url: `${origin}/`, folder: '/notes/inbox' })
  assert.deepEqual(value, { status: 200, files: ['/notes/inbox/desktop.png', '/notes/inbox/mobile.png'] })
  assert.deepEqual(dimensions(files.get('/notes/inbox/desktop.png')), [1440, 900])
  assert.deepEqual(dimensions(files.get('/notes/inbox/mobile.png')), [390, 844])
  assert.deepEqual(policies, ['policy of this session', 'policy of this session'])
})

test('runs the steps first, and reports the HTTP status', async () => {
  const only = { folder: '/notes', sizes: ['mobile'] }
  const plain = await call({ ...only, url: `${origin}/missing` })
  assert.deepEqual(plain.value, { status: 404, files: ['/notes/mobile.png'] })
  const changed = await call({ ...only, url: `${origin}/missing`, steps: [
    { action: 'wait_for', target: '#title' },
    { action: 'fill', target: '#title', text: 'Call Ana' },
    { action: 'press', text: 'Tab' },
    { action: 'click', target: 'role=button[name="Add"]' },
  ] })
  assert.notDeepEqual(changed.files.get('/notes/mobile.png'), plain.files.get('/notes/mobile.png'))
})

test('refuses bad arguments before it opens a browser', async () => {
  await assert.rejects(
    call({ url: 'https://example.com', folder: 'notes', steps: [{ action: 'fill', target: '#title' }] }),
    /url must be.*folder must be an absolute path.*step 1 \(fill\) needs text/,
  )
})

test('saves nothing when a step leaves this computer or a write is refused', async () => {
  const steps = [{ action: 'click', target: '#away' }]
  await assert.rejects(call({ url: `${origin}/`, folder: '/notes', steps }), /not on this computer|Step 1/)
  await assert.rejects(call({ url: `${origin}/`, folder: '/etc' }, { deny: true }), /outside the workspace/)
})

test('runs no step on a page that is not on this computer', async () => {
  let clicks = 0
  const outside = createServer((request, response) => {
    if (request.url === '/click') clicks++
    response.writeHead(200, { 'content-type': 'text/html' }).end('<button onclick="fetch(\'/click\')">Go</button>')
  })
  await new Promise<void>(resolve => outside.listen(0, '127.0.0.2', resolve))
  elsewhere = `http://127.0.0.2:${(outside.address() as AddressInfo).port}/`
  try {
    const steps = [{ action: 'click', target: 'button' }]
    await assert.rejects(call({ url: `${origin}/elsewhere`, folder: '/notes', steps }), /not on this computer/)
    assert.equal(clicks, 0)
  } finally {
    outside.closeAllConnections()
    outside.close()
  }
})

test('stops when the call is cancelled', async () => {
  const signal = AbortSignal.timeout(1_500)
  const started = Date.now()
  await assert.rejects(call({ url: `${origin}/hang`, folder: '/notes' }, { signal }), { name: 'TimeoutError' })
  assert.ok(Date.now() - started < 10_000)
})
