Factory additions to this skill. They replace its steps where they differ. For design work other than `init`, `shape` and `document`, read `{{dir}}/design.md` and follow the Factory delivery steps.

**`init`, `shape` and `document`** plan, they do not build. Work in a worktree from the start, as in step 1 of the Factory delivery steps, deliver the files they write as a docs-only change, then end your turn and wait. Next command: after `init`, `/impeccable shape` if there is no look yet; after `shape`, "go" if there is a plan, otherwise `/grill-me` or `/to-spec`; after `document`, whatever the user was doing. When they ran as part of `/grill-me`, continue there instead.

**`shape`** is where the user chooses the look:
- If an interface exists without `DESIGN.md`, offer `/impeccable document` instead, unless the user wants a redesign or a new screen.
- Skip questions that `PRODUCT.md`, the glossary or the conversation already answers. Never suggest a look in a question.
- For a new look, follow `reference/new-work-world.md` with `concept-seed`. Give every card an HTML sketch. There is no image generation here.
- The reference files have lines so long that the `read` tool cuts them; read those with `fold -s -w 1000 <file>`.
- **The sketch page** must run as one background job, because the sandbox ends a page's process together with the command that started it. So replace `--start`, `--wait` and `--update` with `impeccable serve-question --payload <file> --timeout 7200`, run with `run_in_background` from the worktree. Write the sketches right after it starts: the page shows only files written after that.
  - Read the address from the job's output, give it to the user as a link, and end your turn. Never choose for them. The job ends when they answer.
  - Its output then has an `ANSWER` line. For `reroll`, run `concept-seed` again as the skill describes and start a new page with the new cards. Give the user the new link.
  - If it ended without an answer, ask in the chat whether to open it again.
- **Save the choice**, once the user confirms the brief:
  - Write the brief, with the six-part direction contract and its seed reference from `reference/new-work.md`, using `impeccable surface-brief write <main file of the first screen> <body file>`. The file does not need to exist yet.
  - Copy the chosen sketch to `docs/design/<screen>.html` and name that path in the brief. Say whether the user picked the look from sketches or described it, and quote their words.
  - Commit only the brief and that sketch. Delete the other sketches, the page's payload, notes and downloaded reference images.
  - Do not write `DESIGN.md` yet: it records the built result.
