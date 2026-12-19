# Nived Factory

Nived Factory is a plugin that turns [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) into a software factory. It is one bundle made of separate components, and you can switch each one on or off in **Plugins**.

The project is at an early stage. It currently has three components:

| Component | What it adds |
|---|---|
| Factory | A preset with everything in Standard mode, plus the skills packaged with the plugin |
| Web search | Free web search through your own [SearXNG](https://docs.searxng.org) instance |
| Web fetch | The main content of long web pages, which dsh's built-in fetch cuts short |

## Requirements

- dsh 0.3.x, from 0.3.0-rc.4
- Node.js 24 or later
- pnpm
- For Web search: a running SearXNG instance with `json` enabled under `search.formats` in its `settings.yml`

## Install

Install it from a checkout (`pnpm install` also builds it), then add it to the web profile:

```sh
git clone https://github.com/shashanihumanth/nived-factory.git
cd nived-factory
pnpm install
dsh plugin --profile web add .
```

pnpm may list the plugin's skills as awaiting approval. You can ignore that: dsh loads them itself.

Restart `dsh web`, then open **Plugins → Nived Factory**. The profile links to the checkout, so keep the folder.

To uninstall:

```sh
dsh plugin --profile web remove nived-factory
```

## Factory preset

Choose **Factory** in the preset picker when you start a session, or make it the default in **Settings → Agent presets**. It has everything Standard mode has, and the plugin's skills appear only there, so dsh's own presets stay unchanged.

Factory reads Standard when dsh starts. After a dsh update, or after you change Standard, restart dsh and Factory has the same changes.

Factory needs a profile that has the Standard preset, such as `web`. In `dsh headless`, which has no Standard preset, this component reports that it did not start and everything else works; switch it off there to hide the message.

A session keeps the preset it started with. If you switch this component off and restart dsh, you can still read Factory sessions, but they cannot continue until you switch it on and restart again.

If Factory is your default preset, choose another default before you switch this component off or uninstall the plugin. Otherwise every new session fails with `Unknown agent preset: factory` until you choose one.

## Web search

This component makes SearXNG the provider for dsh's `web_search` tool. If SearXNG is down, the search fails with a clear error and never falls back to a paid API.

It expects SearXNG at `http://127.0.0.1:8080`. To use another address, add this to `~/.dsh/profiles/web/cordis.patch.yml` and restart dsh:

```yaml
- id: nived-factory-web-search
  config:
    baseURL: https://search.example.com
```

The address cannot contain a username or password.

SearXNG's own search commands, such as `!npm` or `:en`, are searched as ordinary words. Otherwise a query like `css :has selector` would lose `:has`.

Agents often send several searches at once. SearXNG handles 4 at a time by default; set `GRANIAN_BLOCKING_THREADS=16` on its container to raise that.

## Web fetch

dsh's built-in fetch keeps only the first 100,000 characters of a page's HTML, and many documentation sites fill those with scripts and menus. This component uses the same fetcher but first removes scripts, menus and styling, and keeps the page's main content. Up to 200,000 characters of what remains are converted. It sends no credentials, and it cannot read PDFs or pages that need JavaScript or sign-in.

## Choosing another provider

To use another provider for search or fetch, or after you switch one of these components off, choose one in **Plugins → Web search and fetch**.

## Develop

```sh
pnpm typecheck
pnpm test
pnpm build
```

Restart dsh after a build to load the new code.

| Path | Contents |
|---|---|
| `cordis.patch.yml` | The component rows that dsh loads |
| `src/` | One module for each component |
| `skills/` | Skills for Factory sessions, one `<name>/SKILL.md` each |
| `locale/`, `icons/` | Titles, descriptions, and icons shown in **Plugins** |
| `docs/` | The plugin page's detail document |

To add a component, create `src/<component>.ts`, export it from `package.json` with its locale and icon, and add its row to `cordis.patch.yml`. Skills, prompts and hooks belong in the Factory preset instead: add skills to `skills/`, and plugin rows to `src/preset.ts`.

## License

[MIT](LICENSE)
