# Brief for a ticket worker

You build one ticket of a spec. Your message names the ticket, the integration branch and the notes folder. You do not open, merge or comment on pull requests. The other files named here are in the same folder as this one.

1. Run `git fetch origin`, then call `enter_worktree` with `name: ticket-<n>-<short-slug>` and `from: origin/<integration branch>`. Confirm that `git merge-base --is-ancestor origin/<integration branch> HEAD` succeeds.
2. Read the ticket with its comments, and the notes folder. In a public repository, `security.md` says whose comments count. Post the acknowledgment from `ticket-comments.md`.
3. Call the `tdd` skill and build the ticket. The spec and ticket already settle the test seams, so test at those without asking. For a ticket labelled `frontend`, also call the `impeccable` skill and read `screenshots.md` before the first UI edit. Update the README if the ticket changes how people install, configure or use the project, as `readme.md` describes.
4. Commit. Merge the latest `origin/<integration branch>` into your branch, then run the checks that CI runs until they pass. Read each of your commits for secrets and personal data, as `security.md` describes, then push your branch.
5. Write the report from `ticket-comments.md` to `<notes folder>/ticket-<n>.md`. For a `frontend` ticket, add the screenshots, as `screenshots.md` describes but with `<notes folder>/ticket-<n>/` as the folder. Post the report with `gh issue comment <n> --body-file`. If the browser is refused, which is normal outside Full access, leave the report unposted: the agent that started you adds the screenshots and posts it.
6. Reply with your branch, its last commit, the report file and whether you posted it, the views that still need screenshots with how to open them, and anything unfinished. Leave the worktree in place.
