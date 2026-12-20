Factory additions to this skill:

- The stop comes after charting the map, and after each ticket that you resolve.
- Research and prototypes live on `research/<name>` and `prototype/<name>` branches, each built in its own worktree and pushed. They are never merged, so they need no pull request and no CI.
- Glossary and ADR changes are docs-only changes for the default branch.
- If the map's Notes carry execution into the map, that code goes through the Factory delivery steps.
- **Cleanup**, before you stop: once a branch is pushed and linked from its ticket, remove its worktree and local branch, and any temporary files. Keep the remote `research/*` and `prototype/*` branches, because the tickets link to them.

Next command: `/wayfinder <map>` for the next ticket, or `/to-spec` when the map is clear.
