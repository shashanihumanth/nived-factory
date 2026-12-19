import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import WebRuntime from '@deepseek-ai/dsh-web'
import * as webSearch from '../src/web-search.ts'

const engines = [
  { name: 'alpha', enabled: true, categories: ['general'] },
  { name: 'beta', enabled: true, categories: ['general'] },
  { name: 'gamma', enabled: false, categories: ['general'] },
  { name: 'delta', enabled: true, categories: ['images'] },
]

/** Starts a fake SearXNG under a path prefix and a dsh web service that uses it. */
async function setup(t: TestContext, { status = 200, body = {} as unknown, headers = {} } = {}) {
  const requests: string[] = []
  const server = createServer((request, response) => {
    requests.push(request.url ?? '')
    if (request.url === '/searx/config') return void response.end(JSON.stringify({ engines }))
    response.writeHead(status, headers).end(typeof body === 'string' ? body : JSON.stringify(body))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const ctx = new Context()
  await ctx.plugin(WebRuntime, { searchProvider: 'searxng' })
  const baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/searx`
  const plugin = await ctx.plugin(webSearch, { baseURL })
  return { ctx, plugin, requests, server }
}

test('maps results, encodes the query and unregisters on unload', async (t) => {
  const { ctx, plugin, requests } = await setup(t, {
    body: {
      results: [
        { url: 'https://a.example/', title: 'A', content: 'About A', publishedDate: '2026-01-02T00:00:00' },
        { url: 'https://b.example/', title: '', content: null, publishedDate: null },
        { title: 'No address' },
      ],
      unresponsive_engines: [['alpha', 'timeout']],
    },
  })
  assert.deepEqual(await ctx.web.search({ query: 'c++ & rust?' }), {
    sources: [
      { url: 'https://a.example/', title: 'A', snippet: 'About A', summary: 'About A', publishedAt: '2026-01-02T00:00:00' },
      { url: 'https://b.example/' },
    ],
    truncated: false,
  })
  assert.deepEqual(requests, ['/searx/search?q=c%2B%2B+%26+rust%3F&format=json'])

  await plugin.dispose()
  assert.deepEqual(ctx.web.listProviders().search, [])
})

test('searches for words that SearXNG would read as commands', async (t) => {
  const { ctx, requests } = await setup(t, { body: { results: [], unresponsive_engines: [] } })
  const queries = {
    'css :has selector': 'css has selector',
    '!npm ci': 'npm ci',
    'what does !!g mean': 'what does g mean',
    'latency <5 ms': 'latency 5 ms',
    'a != b := c !! <div> std::map x:y': 'a != b := c !! <div> std::map x:y',
  }
  for (const query of Object.keys(queries)) await ctx.web.search({ query })
  assert.deepEqual(
    requests.map(url => new URL(url, 'http://localhost').searchParams.get('q')),
    Object.values(queries),
  )
})

test('tells no results apart from every engine failing', async (t) => {
  const partial = await setup(t, { body: { results: [], unresponsive_engines: [['alpha', 'timeout']] } })
  assert.deepEqual(await partial.ctx.web.search({ query: 'x' }), { sources: [], truncated: false })

  const total = await setup(t, { body: { results: [], unresponsive_engines: [['alpha', 'timeout'], ['beta', 'CAPTCHA']] } })
  await assert.rejects(total.ctx.web.search({ query: 'x' }), {
    code: 'WEB_PROVIDER_ERROR', message: /alpha \(timeout\), beta \(CAPTCHA\)/,
  })
})

test('reports bad answers and never follows a redirect', async (t) => {
  const cases = [
    { status: 403, message: /search\.formats/ },
    { status: 302, headers: { location: '/searx/config' }, message: /HTTP 302/ },
    { body: '<html>', message: /invalid response/ },
    { body: { error: 'x' }, message: /invalid response/ },
  ]
  for (const { message, ...answer } of cases) {
    const { ctx, requests } = await setup(t, answer)
    await assert.rejects(ctx.web.search({ query: 'x' }), { code: 'WEB_PROVIDER_ERROR', message })
    assert.equal(requests.length, 1)
  }
})

test('reports an unreachable instance and a cancelled search', async (t) => {
  const { ctx, server } = await setup(t)
  await assert.rejects(ctx.web.search({ query: 'x' }, AbortSignal.abort()), { code: 'WEB_ABORTED' })
  await new Promise(resolve => server.close(resolve))
  await assert.rejects(ctx.web.search({ query: 'x' }), { code: 'WEB_PROVIDER_ERROR', message: /Cannot reach SearXNG/ })
})

test('rejects an address that is not http or that holds a password', async () => {
  const ctx = new Context()
  await ctx.plugin(WebRuntime, {})
  await assert.rejects(async () => { await ctx.plugin(webSearch, { baseURL: 'file:///etc' }) }, /http or https/)
  await assert.rejects(async () => { await ctx.plugin(webSearch, { baseURL: 'http://user:secret@localhost' }) }, (error: Error) =>
    /username or password/.test(error.message) && !error.message.includes('secret'))
})
