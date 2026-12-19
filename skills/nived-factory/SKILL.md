---
name: nived-factory
description: Explains the Nived Factory plugin, what it adds to DeepSeek Harness, and how to manage it. Use when the user asks about Nived Factory.
---

# Nived Factory

Nived Factory is a DeepSeek Harness (dsh) plugin that turns dsh into a software factory. It is one bundle made of separate components.

## Components

| Component | What it adds |
|---|---|
| Factory | Adds the Factory preset: everything in Standard mode, plus the skills packaged with the plugin |
| Web search | Makes a SearXNG instance the provider for `web_search` |
| Web fetch | Makes `web_fetch` return the main content of long pages that the built-in fetch cuts short |

## Managing it

- Turn the plugin or a single component on or off in **Plugins → Nived Factory**.
- Remove it with `dsh plugin --profile <profile> remove nived-factory`, then restart that profile.
- Choose **Factory** in the preset picker when starting a session, or make it the default in **Settings → Agent presets**. The packaged skills appear only in Factory sessions.
- After a restart with the Factory component off, Factory sessions can be read but not continued until it is switched on and dsh restarts again.
- If new sessions fail with `Unknown agent preset: factory`, Factory is still the default but is off or uninstalled: choose another default in **Settings → Agent presets**.
- If `web_search` cannot reach SearXNG, ask the user to start it or check `baseURL` on the `nived-factory-web-search` row in the profile's `cordis.patch.yml`.
- After switching Web search or Web fetch off, choose another provider in **Plugins → Web search and fetch**; until then `web_search` or `web_fetch` fails.

Describe only the components listed here. If the user asks for something else, say the plugin does not do it yet.
