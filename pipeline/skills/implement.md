Factory additions to this skill:

- Ask what you must ask first. Then call `create_goal`: the work is merged, or parked with the reason, and cleaned up and reported. From then on the user is away.
- Follow the Factory delivery steps from worktree to report. They replace the skill's review: use `{{dir}}/reviewer.md`, not `code-review`. "The current branch" means your worktree's branch, and the work is done when it is merged and cleaned up.
- For a GitHub ticket, read `{{dir}}/ticket-comments.md`. Post the acknowledgment before you start, and the report once CI is green, just before the merge.
- For work that changes what users see, settle the look as `{{dir}}/design.md` describes, and review the result as `{{dir}}/design-review.md` describes before you deliver it. The pull request and the ticket's report both carry the screenshot table.
- The spec and ticket settle the test seams when they name them. Otherwise choose the highest existing seam and state it in the report. Do not ask.
- When the user names no ticket but wants the next one, read `{{dir}}/labels.md` for the order.
