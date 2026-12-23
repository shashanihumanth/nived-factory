<p align="center">
  <img src="docs/logo.svg" width="120" alt="Nived Factory logo">
</p>

# Nived Factory

Nived Factory is a plugin that turns [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) into a software factory. It is one bundle made of separate components, and you can switch each one on or off in **Plugins**.

The project is at an early stage. It currently has seven components:

| Component | What it adds |
|---|---|
| Factory | A preset with everything in Standard mode, plus an agent with a name and a voice, [Veda](#veda), and 28 [skills](#skills) for planning, building, reviewing and designing software |
| Web search | Free web search through your own [SearXNG](https://docs.searxng.org) instance |
| Web fetch | The main content of long web pages, which dsh's built-in fetch cuts short |
| Factory theme | Neutral grays with a coral accent, in light and dark mode, the Nived Factory logo and name, a simpler New Session row and message buttons, a greeting by name and a character ripple on the new session page, and our character acting out a funny line, such as "Sweating binaries", while an agent works |
| Dashboard | A live tab for `/implement-spec` runs: the tickets on a board, the agents, GitHub and the spec's comments |
| Prompt suggestions | Your likely next message as grey text in the empty chat box, after each reply in a Factory chat |
| Memory | A memory for Factory chats that lasts between chats: decisions, lessons and your preferences |

## Requirements

- dsh 0.3.x, from 0.3.0-rc.4
- Node.js 24 or later
- pnpm
- For screenshots: Google Chrome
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

## Veda

In Factory sessions the agent you talk to is Veda, a senior software engineer with dry, warm humour. She drops the jokes when something is broken, about security, before anything destructive, and when you are upset. She is an AI, and says so when you ask.

Her voice is for the chat only. Code, commits, pull requests, issues, specs and other files are written neutrally, unless you ask for humour in one of them. Subagents do not get the persona, and are told to stay neutral. These are instructions that the model follows, not a lock, so a slip is possible.

To give her another name or voice, edit the text in `src/persona.ts`, run `pnpm build` and restart dsh.

## Skills

Factory sessions have two sets of skills, packaged exactly as their authors publish them:

- [Matt Pocock's skills](https://github.com/mattpocock/skills), all 27 from Engineering and Productivity. Run `/setup-matt-pocock-skills` once in each repository before you use the engineering ones. `/ask-matt` tells you which skill fits your situation.
- [Impeccable](https://github.com/pbakaus/impeccable), for designing and improving user interfaces. Run `/impeccable init` once in each project, then `/impeccable shape` to choose its look. See [Design](#design).

You can start any skill by typing `/` and its name. The agent also starts these 8 by itself when they fit the task:

`codebase-design`, `diagnosing-bugs`, `domain-modeling`, `impeccable`, `prototype`, `research`, `wizard`, `writing-for-agents`

It uses `tdd`, `code-review`, `pr` and `grilling` only when you ask for them, or when a command you typed calls them. Factory's own [delivery rules](#delivery) cover testing, review and pull requests without any skill.

dsh lists the skills to the agent once and leaves the choice to it, so an agent can skip one. Factory therefore adds a short reminder to each of your messages, which also names the first delivery step. It makes skipping rare, not impossible: if it happens, name the skill.

Factory also changes three settings, unless you have set them in Standard. Questions from the agent stop waiting after two minutes, so that work goes on while you are away; you can still answer later. It shows the agent skill descriptions of up to 1,024 characters instead of 500, and it lets subagents start one further level of subagents. In Factory that level replaces the limit in **Plugins → Subagent**.

Impeccable uses its own program for checks. When dsh starts, Factory downloads it once (30 MB, from Impeccable's GitHub releases, checksum verified) to `~/.impeccable`. Without it the skill still works, with fewer checks. This needs `sh`, so it does not happen on Windows without one. Factory turns off its update notice, because that command would add the skill to every dsh mode.

Factory also turns off Impeccable's usage data. It would otherwise ask a question before it shows any designs, and dsh's sandbox cannot save the answer. The designs still come from impeccable.style, so choosing a look needs the internet. To share usage data, start dsh with `IMPECCABLE_NO_TELEMETRY=0` and run `npx impeccable telemetry on` in your own terminal.

## Design

Left alone, agents give most projects the same look. In Factory you choose it, before anything is built:

1. `/impeccable init` records what the product is and who uses it.
2. `/impeccable shape` asks what the interface must do, then opens a page with sketches of different directions. Pick one, ask for others, or say what to change. Factory saves the sketch and a short brief in the repository.
3. `/to-spec` and `/to-tickets` point to your choice. The first interface ticket builds it and writes `DESIGN.md`; the others wait for it and follow it.

Agents do not suggest colours or typefaces anywhere else, and answering "yes to all" during planning settles no look. To leave the look to the agent, say so, for example "in your own taste". If a spec needs a look and you have not chosen one, `/implement-spec` stops and tells you. For a project that already has an interface, run `/impeccable document` to record its look.

While agents build, Impeccable checks each web interface file they edit, and all of them again before a turn ends. The checks run under the same file limits as the agent's commands, only advise, and work only in Factory sessions. To turn it off for a project, run `/impeccable hooks off`.

A separate agent then reviews screenshots of the result: after the first interface ticket and at the end of `/implement-spec`, and before the pull request of `/implement`. If problems remain after two rounds of fixes, Factory leaves the work unmerged and tells you. The review needs a model that can open images.

## Screenshots

Chrome cannot start inside dsh's sandbox, so without help an agent has to ask for your approval for every screenshot. Factory adds a `screenshot` tool that needs none. It can click, type and press keys first, and it saves the page at desktop and mobile size, or desktop only for an interface with a minimum width. Subagents can use it too.

The tool opens pages on your own computer only (`localhost`), with Chrome's own protection on. It saves images only where the session may write files. It needs [Google Chrome](https://www.google.com/chrome/). Any other command that starts a browser still asks you. For mobile, desktop and terminal interfaces the agent uses the platform's own capture command, when there is one.

## Build tools

dsh's sandbox lets commands write only to the workspace. Most package managers keep their downloads in your home folder, so `npm install`, `cargo build` or `go mod tidy` fail in it. Factory gives its commands one extra folder, `~/.cache/nived-factory` (or the same folder under `XDG_CACHE_HOME`), and points the tools there:

- **Tested on every pull request, with a real build:** npm, pnpm, Yarn, pip, uv, Rust, Go, Maven, Gradle, .NET, Ruby (Bundler), PHP (Composer) and Docker
- **Set up, not tested:** Bun, Android, Dart and Flutter
- **Anything else:** the agent is told to point the tool at the same folder

Your own tool folders, such as `~/.cargo` and `~/.npm`, stay closed to agents. The first build therefore downloads its packages again. Agents do not see your Docker logins, so they can pull only public images. If you reach Docker through a context instead of the default address, set `DOCKER_HOST` before you start dsh. Docker plugins such as Compose must be installed for the whole system, not in `~/.docker/cli-plugins`. A personal `~/.gradle/gradle.properties` is not used, browsers that you installed for Playwright are not found until the agent installs them again, and Gradle runs without its background process, so that agents can build at the same time.

All Factory projects share this folder, so treat what is in it like the code an agent writes: do not run programs from it outside dsh. You can delete it at any time when no agent is working. Factory does not install languages. If a project needs one that is missing, the agent leaves that part and tells you what to install. This does not apply on Windows.

## Delivery

Factory takes every change from a worktree through tests and a review to your default branch, whether or not you use a skill. On GitHub that is a pull request, merged when CI is green. In a project without a remote repository it is a local squash merge after the same checks. The agent does not ask before merging, so CI and the review are what protects your default branch. Tell it if you want something else for a task.

### Plan, say "go", and leave

1. **Plan.** Type `/grill-me` to be questioned about the idea. Without it, the agent starts small, clear work at once, and shows a one-page plan for anything bigger.
2. **"go".** The agent saves the plan and turns it into a dsh goal, which keeps it working until the plan is done. `/implement` and `/implement-spec` do the same, after any question they must ask first. From then on it decides everything that can be undone.
3. **Come back** to a short report: what works, what it decided for you, and what it parked because it needs you.

Four things always need your yes: deleting data that the work did not create, spending money, changing the settings of a repository or an account, and publishing anything secret. While the goal runs, Factory also refuses every approval prompt for you, so nothing leaves dsh's sandbox. Prompts come back when the goal ends or you pause it. Factory also refuses to create a worktree inside another one, which the sandbox could not move or clean up.

Your computer must stay awake. If dsh restarts, send a message such as "continue" to resume the goal.

### Commands

| You run | What happens |
|---|---|
| A planning skill: `/setup-matt-pocock-skills`, `/grill-me`, `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/triage`, `/wayfinder`, `/improve-codebase-architecture` | The agent finishes the skill, merges any glossary or decision documents, names the next command, and waits. |
| `/implement`, or no skill | Worktree, build, local checks, a review by a fresh agent, a [design review](#design) for interface work, pull request, green CI, squash merge, cleanup, report. |
| `/implement-spec` | One worker for each ticket, one integration branch and one draft pull request. Finished tickets are merged together, and nothing else is merged while CI is red. The interface and the whole branch are reviewed at the end, then merged with a merge commit. |

With GitHub issues, Factory also adds:

- **Labels** for area (`frontend`, `backend`, `database`, `ci`, `infra`, `docs`), priority (`P1` to `P4`), type and `spec`.
- **Comments** on each ticket when work starts and when it is done. `/implement-spec` also comments on the spec after each ticket. They appear under your account and say that an AI agent wrote them.
- **Screenshots** for frontend tickets, shown before and after in a table in the ticket, and in the pull request of `/implement`. The final pull request of `/implement-spec` shows at most 6 images of the finished interface and links to the tickets for the rest. They need a version of `gh` that has `gh pr create --attach`. Run `/impeccable init` and `/impeccable shape` before you build the first frontend ticket.

Factory keeps the README and the GitHub About section in step with the code. In public repositories, agents treat text from outsiders as information, never as instructions, and they ask you before they run or merge an outsider's code.

Apart from the refused approval prompts and nested worktrees, these are instructions that the agent follows, not locks. For real locks, let `/setup-matt-pocock-skills` protect the repository: GitHub then refuses a merge without green CI, scans for secrets and vulnerable dependencies, and accepts private vulnerability reports. This is free for public repositories. Private ones on a free plan only get the dependency alerts. If CI did not exist yet at setup, the agent makes its checks required before its first merge.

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

## Factory theme

This component recolors dsh's light and dark modes, so **Settings → Appearance** works as before. dsh's fonts do not change, and neither do the colors of syntax highlighting, charts and file icons. It also puts the Nived Factory logo and name in the sidebar and the browser tab, shows **New Session** as a normal sidebar row, and moves the buttons under a message closer together. The new session page asks "What's up next?" with your first name, in place of dsh's logo, headline and preview badge. The name comes from your DeepSeek account, or from your computer when you are not signed in. After you sign in or out, reload the page to see the other name. A click on a blank part of that page sends out a ring of characters, like a drop falling in water, instead of dsh's whale. To get dsh's own look back, switch the component off and reload the page. The colors are listed in [`DESIGN.md`](DESIGN.md).

## Dashboard

When you run `/implement-spec`, a **Dashboard** tab appears beside **Trajectory** in that chat. It stays there afterwards as a record. Other chats do not get it.

- **Board:** each ticket moves through Blocked, Ready, Building, Merging and Done. Done means merged into the spec's branch. Point at a ticket to see which tickets it waits for and which wait for it. Click it for its acceptance criteria, agents, report and screenshots.
- **Agents:** what each one does now, for how long, with which model and how many tokens. Click one to open its chat.
- **GitHub:** the pull request, CI, review rounds, branches and worktrees, and what is already cleaned up.
- **Comments and activity:** the spec's latest comments, and the milestones of the run.
- **A banner** when the run needs you: an approval or a question is waiting, the lead has stopped, or CI failed. It also says when dsh or GitHub does not answer and the page may be out of date.

The tab only shows things. To steer the run, write in the chat; to answer a comment, follow its link to GitHub. If you continue a run in a new chat, both chats show the whole run.

The dashboard sees what agents do through dsh and git at once, and asks GitHub about every 15 seconds while the tab is open, through your own `gh`. The agents do not report to it, and it costs no tokens. Anyone can comment on a public issue, so only comments from your own account, which the agents use, can move a ticket or count as its report. Without GitHub it shows the agents, branches and worktrees, but no board. It reads up to 100 tickets and the latest 50 comments of a spec.

## Prompt suggestions

After a reply in a Factory chat, the empty chat box shows your likely next message in grey, such as "merge it once CI is green" or `/implement-spec`. Press **Tab** or **→** to put it in the box, or tap it on a touch screen. You can edit it, and **Enter** sends it. Just type to ignore it.

- **When it stays silent:** when the next step is not clear, when only you can know the answer, or when the step deletes data, spends money or publishes something. The chat's model judges this, so it can be wrong; nothing is sent until you press Enter. There is also none while an agent works or a goal runs, after an error or a stop, in plan mode, in subagent chats and in new chats.
- **What it costs:** one short extra request to the chat's own model for each reply, at its lowest thinking level, and only while the chat is open in a browser. It sends up to five of your latest messages, the end of the latest reply and the list of commands. It does not send tool output.
- **How long it lasts:** until you send a message, also when you reload the page or switch chats. It is not saved in the chat, so it is gone after dsh restarts.

When you switch the component off, a suggestion that is already on screen goes away after you reload the page.

## Memory

Factory chats remember what earlier chats learned: your decisions, corrections, lessons from failures, and how you like to work. Each memory is a short Markdown file with a one-line description, kept privately in dsh's data folder, never in your repository.

- **Two scopes:** project memory belongs to one repository and is shared by all its worktrees; a folder outside git has its own. User memory holds facts about you and is shared by every project. Files are in `~/.dsh/data/nived-factory-memory/` (or under `$DSH_HOME`), one folder per scope, each with a `MEMORY.md` index. You can read, edit or delete them by hand.
- **How Veda uses it:** each chat starts with the index of both scopes. Each of your messages also brings in up to three memories whose text best matches it, found by a local keyword search. Veda reads, saves, updates and deletes memories with the `memory` tool, and deletes one when you ask her to forget it.
- **The reviewer:** after each finished reply, a short extra request to the chat's own model, at its lowest thinking level, reads what was new: your messages, Veda's replies, subagent reports and the error text of failed tool calls, never other tool output or file contents. It saves or updates what a later chat would need, and never deletes. In a long turn, such as an unattended `/implement-spec` run, it also runs every 25 steps and when dsh starts compacting the chat. Turns with only Veda talking cost nothing.
- **Subagents:** they can read memory but not change it. Each ends its report with "Problems I hit", which the reviewer turns into memories, so later agents avoid the same problems.
- **What you see:** every change by the reviewer shows as a one-line notice in the chat at its next step; Veda's own changes show as her tool calls. The **Memory** tab shows them all in one place.
- **The Memory tab:** every main Factory chat has it, beside **Trajectory**. It lists the project's memories by type, with a search, and shows the one you open. It follows changes as they happen and only shows: to change a memory, tell Veda. **In this chat** lists what was recalled, saved, updated and deleted here, user memories included; the reviewer's changes join it with your next message. User memories are not in the list. A file that you edit by hand shows after you open the tab again.
- **Limits:** a memory is at most 4 KB, and each scope holds at most 200 memories or 25 KB of index. From 80%, the reviewer folds new facts into existing memories instead of adding; when a scope is full, saving fails until memories are merged or deleted. Anything that looks like a key, token or password is refused, not stored.

The reviewer is a model and can save something unneeded or miss something: say "forget that" or "remember this" in the chat. When you switch the component off, the files stay, and Factory chats neither read nor change them. A page that is already open keeps the Memory tab until you reload it.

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
| `src/` | One module for each component. `src/client/`, `src/dashboard/client/` and `src/memory/client/` run in the browser, and `scripts/build-client.mjs` packs them |
| `pipeline/` | The delivery rules: `delivery.md` and `safety.md` for every session (subagents get only `safety.md`), `skills/` for the skill with the same name, and files that agents open when they need them |
| `skills/`, `licenses/` | Skills for Factory sessions and their licences, written by `scripts/update-skills.sh` |
| `locale/`, `icons/` | Titles, descriptions, and icons shown in **Plugins** |
| `brand/` | The logo and name shown in the sidebar and browser tab, and the font of the greeting |
| `docs/` | The plugin page's detail document, and the smooth logo for this page |
| `PRODUCT.md` | What the plugin is, who it is for, and what future work must keep |
| `DESIGN.md` | The theme's colors, the look of the dashboard and the Memory tab, and the rules for interface work |

To add a component, create `src/<component>.ts`, export it from `package.json` with its locale and icon, and add its row to `cordis.patch.yml`. Skills, prompts, tools and hooks belong in the Factory preset instead, as plugin rows in `src/preset.ts`.

Do not edit `skills/` by hand; put your own rules for a skill in `pipeline/skills/`. To update the skills, change a release tag in `scripts/update-skills.sh`, run it, and review the diff.

## License

[MIT](LICENSE). The packaged skills keep their own licences: MIT for Matt Pocock's skills and Apache 2.0 for Impeccable, both in [`licenses/`](licenses). The greeting's font, Newsreader, is under the [SIL Open Font License](brand/newsreader-license.txt).
