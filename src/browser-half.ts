/** Loads the package's one browser half for the components that need it. */
import { EntryTree } from '@deepseek-ai/cordis-plugin-loader'
import type { Context } from '@deepseek-ai/cordis'

/**
 * dsh gives a browser half only to a row named exactly like its package, and shows such a row under the package's title.
 * Each component therefore mounts that row itself: the user sees only the components, and dsh loads the script once for
 * as long as one of them is on.
 */
class BrowserHalf extends EntryTree {
  override commit(): void {}
}

export async function mountBrowserHalf(ctx: Context): Promise<void> {
  const browserHalf = new BrowserHalf(ctx)
  ctx.effect(() => () => { browserHalf.root.stop() })
  await browserHalf.create({ name: 'nived-factory' })
}
