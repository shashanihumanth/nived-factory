// Bundles the Dashboard's browser half in the form that dsh loads: a script that hands dsh's own React to one function.
import { build } from 'esbuild'

const { name } = (await import('../package.json', { with: { type: 'json' } })).default

await build({
  entryPoints: ['src/dashboard/client/index.tsx'],
  outfile: 'lib/client.js',
  bundle: true,
  format: 'cjs',
  target: 'es2024',
  external: ['react'],
  loader: { '.css': 'text' },
  jsx: 'transform',
  banner: { js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(name)}, factory(require) { const module = { exports: {} };` },
  footer: { js: 'return module.exports } });' },
})
