# Design work

The skill's own files are in `../skills/impeccable/`, from the folder of this file. Some of them have lines so long that the `read` tool cuts them; read those with `fold -s -w 1000 <file>`.

## Is there a look?

| What you find | What to do |
|---|---|
| `DESIGN.md` | Follow it. |
| No `DESIGN.md`, but a brief in `.impeccable/surfaces/` with a direction contract | The user chose this look. Build it as the brief and its sketch show. |
| No `DESIGN.md`, but the user described the look in their own words | Follow their words, and quote them where you record the look. |
| An interface in the code, but none of the above | Keep its look. Suggest `/impeccable document`, which records it. A fix or an addition does not wait for this. |
| None of the above, and the work needs a new look | While you plan: call the `impeccable` skill and run `init` if there is no `PRODUCT.md`, then `shape`, as `skills/impeccable.md` in this folder describes. The user picks from its sketches. After "go": choose it yourself, as below, and say so in the report. A subagent reports a missing look to the agent that started it. |

If the user leaves the look to you ("your taste"), or is away, do not pick the first one that comes to mind: follow `reference/new-work.md` without the questions, and build the direction that `concept-seed` assigns.

## Building

1. Read the playbook that fits before the first UI edit: `reference/new-work.md` for a new screen or look, the command's own file for something narrower, such as `reference/harden.md`. Also read `reference/craft-floor.md`, and `reference/ios.md` or `reference/android.md` for a native interface. Build in code: there is no image generation here. The user's questions are already answered by the spec, the ticket and the brief.
2. Findings from Impeccable's design checks arrive by themselves after an edit and before your turn ends. Fix the real ones. "The spec says so" excuses a finding only when the spec quotes the user's words or the user's sketch has it; then record it with `impeccable hooks ignore-value`, as `reference/hooks.md` describes. The checks do not see files that you write with shell commands, so also run `impeccable detect --json --changed` once before you commit.
3. When the screens work, go through `reference/polish.md` once, within the scope of your task. Then take the final screenshots.
4. If you built a new look, write `DESIGN.md` and `.impeccable/design.json` from the finished result, as `reference/document.md` describes, and commit both with the brief.

Where the skill asks for its finish review, skip it: `design-review.md` says who does that and when.
