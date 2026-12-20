Factory additions to this skill:

- Follow the Factory delivery steps from worktree to cleanup. "The current branch" means your worktree's branch, and the work is done when the pull request is merged and cleaned up.
- For a GitHub ticket, read `{{dir}}/ticket-comments.md`. Post the acknowledgment before you start, and the report once CI is green, just before the merge.
- For a ticket labelled `frontend`, the pull request and the report both carry the screenshot table. If it needs a new look and none is settled, stop before building and tell the user to run `/impeccable shape`, as `{{dir}}/design.md` describes. Before you open the pull request, review the result as `{{dir}}/design-review.md` describes. The same goes for work without a ticket that changes what users see.
- The spec and ticket settle the test seams when they name them. Otherwise choose the highest existing seam and state it in the report.
- When the user names no ticket but wants the next one, read `{{dir}}/labels.md` for the order.
