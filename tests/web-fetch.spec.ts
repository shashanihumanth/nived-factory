import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { formatFetchOutput } from '@deepseek-ai/dsh-tool-web'
import WebRuntime from '@deepseek-ai/dsh-web'
import * as webFetch from '../src/web-fetch.ts'

async function fetchPage(t: TestContext, body: string, type = 'text/html') {
  const server = createServer((_request, response) => { response.writeHead(200, { 'content-type': type }).end(body) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const ctx = new Context()
  await ctx.plugin(WebRuntime, { fetchProvider: 'full-page' })
  const plugin = await ctx.plugin(webFetch)
  const result = await ctx.web.fetch({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` })
  await plugin.dispose()
  assert.deepEqual(ctx.web.listProviders().fetch, [])
  return result.body.content
}

const article = 'Useful words, İstanbul. '.repeat(30)

test('keeps the title and main content that clutter would push past the cut', async (t) => {
  const content = await fetchPage(t, `<html><head><title>Guide</title><script>const x = "<main>"${' '.repeat(300_000)}</script></head>
    <body><nav>Menu</nav><MAIN class="a b" data-x='1' id="top"><!-- note --><p hidden>${article}</p></MAIN><footer>Foot</footer></body></html>`)
  assert.equal(content, `<title>Guide</title><MAIN id="top"><p hidden>${article}</p></main>`)
})

test('closes tags that HTML lets authors leave out', async (t) => {
  const page = await fetchPage(t, `<main><nav><ul><li>Menu</ul></nav><ul><li>One<p>more<li>Two</ul><p>${article}<br><p>End</b></main>`)
  assert.equal(page, `<main><ul><li>One<p>more</p></li><li>Two</li></ul><p>${article}<br></p><p>End</p></main>`)
})

test('lets dsh convert a long page with unclosed tags', async (t) => {
  const page = await fetchPage(t, `<main>${`<p>Some text<ul><li>One<li>Two</ul>`.repeat(1000)}NEEDLE</main>`)
  assert.match(formatFetchOutput({ url: 'x', statusCode: 200, truncated: false, body: { kind: 'html', content: page } }, 200_000), /NEEDLE/)
})

test('keeps code samples and their language', async (t) => {
  const code = '<pre><code class="language-html">&lt;div class="box" data-id="1"&gt;</code></pre>'
  assert.ok((await fetchPage(t, `<main>${article}${code}</main>`)).includes(code))
})

test('keeps the whole page when main is missing or empty', async (t) => {
  for (const page of [`<nav>Menu</nav><p>${article}</p>`, `<nav>Menu</nav><main></main><p>${article}</p>`]) {
    assert.equal(await fetchPage(t, page), page)
  }
})

test('keeps what follows elements whose names only start like clutter', async (t) => {
  for (const tag of ['script-loader', 'style-guide', 'template-card', 'noscript-note', 'nav-bar', 'main-nav']) {
    const content = await fetchPage(t, `<body><${tag}>x</${tag}><main><p>${article}</p><${tag}>x</${tag}><p>Last</p></main>`)
    assert.ok(content.includes(article) && content.includes('Last'), tag)
  }
})

test('leaves text files unchanged', async (t) => {
  const text = '# Title\n<!-- kept --> <script>kept</script>'
  assert.equal(await fetchPage(t, text, 'text/markdown'), text)
})

test('stays fast on hostile markup', async (t) => {
  for (const part of ['<!--', '<script', '<a class="', '<main>', '</main', '<title>', ' data-a="', '<', '<nav>', '<p>', '<div>', '<b></i>']) {
    const started = performance.now()
    await fetchPage(t, part.repeat(Math.floor(2_000_000 / part.length)))
    assert.ok(performance.now() - started < 3000, `${part} took too long`)
  }
})
