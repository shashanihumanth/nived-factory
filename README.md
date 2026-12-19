# Nived Factory

Nived Factory is a plugin that turns [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) into a software factory. It is one bundle made of separate components, and you can switch each one on or off in **Plugins**.

The project is at an early stage. It currently has two components:

| Component | What it adds |
|---|---|
| Skills | The skills packaged with the plugin, available in every session |
| Web search | Free web search through your own [SearXNG](https://docs.searxng.org) instance |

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

## Web search

This component makes SearXNG the provider for dsh's `web_search` tool. Web fetch keeps dsh's built-in direct fetch. If SearXNG is down, the search fails with a clear error and never falls back to a paid API.

It expects SearXNG at `http://127.0.0.1:8080`. To use another address, add this to `~/.dsh/profiles/web/cordis.patch.yml` and restart dsh:

```yaml
- id: nived-factory-web-search
  config:
    baseURL: https://search.example.com
```

The address cannot contain a username or password.

SearXNG's own search commands, such as `!npm` or `:en`, are searched as ordinary words. Otherwise a query like `css :has selector` would lose `:has`.

To use another provider, or after you switch this component off, choose one in **Plugins → Web search and fetch**.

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
| `skills/` | Packaged skills, one `<name>/SKILL.md` each |
| `locale/`, `icons/` | Titles, descriptions, and icons shown in **Plugins** |
| `docs/` | The plugin page's detail document |

To add a component, create `src/<component>.ts`, export it from `package.json` with its locale and icon, and add its row to `cordis.patch.yml`.

## License

[MIT](LICENSE)
