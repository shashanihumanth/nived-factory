# Design review

A fresh reviewer judges the finished interface from its screenshots. It catches what tests and code review cannot: a bland or broken look, and drift from what the user chose.

1. **Screenshots.** Take them again from the merged or finished code, as `screenshots.md` describes: each main view at both sizes (desktop only when `screenshots.md` says so), plus the states that matter, such as empty, error and dark mode. Open each one to confirm that it shows the right view.
2. **Reviewer.** Start a fresh subagent that has not seen the work, never a fork. Its model must be able to open images. Give it this brief, with full paths:
   - Read `../skills/impeccable/reference/degraded/finish-reviewer.md`, from the folder of this file, and follow it. Ignore its opening paragraph: you are the separate reviewer. Change no files.
   - The user's request or the spec, and `PRODUCT.md`.
   - The look: `DESIGN.md`, the brief in `.impeccable/surfaces/` with its direction contract, and the sketch that the user chose. The sketch fixes composition, palette and type; its placeholder content does not count.
   - The list of screenshots. They replace `.impeccable/review/`, and all of them are required.
   - The main interface files, the findings that the design checks left open, and `../skills/impeccable/reference/craft-floor.md`. For a native interface, also `ios.md` or `android.md` from that folder, and that no automatic check ran.
   - The brief's seed reference comes from `/impeccable shape`, whose record is deleted with its worktree. Accept it as written: do not run `concept-seed --check-seed` or look for the record.
   - This is a code-led build without image generation. If the screens extend an existing look, judge them against `DESIGN.md` and expect no seed reference.
   - Start the reply with how many screenshots you could open and see.
3. **Act on its first word:**
   - `ship`: done.
   - `recapture`: fix the screenshots and ask again. This does not count as a round.
   - `fix` or `rebuild`: one worker fixes the listed points and nothing else, repeats the checks, and takes the same screenshots again. Send them to the same reviewer for its verdict pass.
4. **At most two rounds of fixes.** If the reviewer still does not say `ship`, park the change: merge nothing to the default branch, leave a pull request a draft, and show what is open in your report, with the screenshots.
5. Report the outcome in the pull request's `## Review` section, or in your report when there is no pull request: what was found, fixed and left.

If the reviewer could not see the screenshots, there was no review. Try a model that can open images; if there is none, say so in the `## Review` section and tell the user.
