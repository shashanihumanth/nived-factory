Factory additions to this skill, for a GitHub tracker. They replace the skill's steps where they differ. You coordinate from the original checkout: subagents write the code, and you own the pull request, the spec comments and the merge.

**Start**
1. Create the integration branch `spec-<n>-<short-slug>` and its worktree as in step 1 of the Factory delivery steps, push it, and call `exit_worktree` to return to the original checkout.
2. Create the notes folder `$(git rev-parse --path-format=absolute --git-common-dir)/factory/spec-<n>`. It is the skill's directory for exploration notes, because the sandbox blocks writing outside the workspace.
3. If an integration branch or comments on the spec show an earlier run, continue from them.

**Each ticket**
1. Take unblocked tickets in priority order, `P1` first. Start a worker for each with this brief: "Read `{{dir}}/ticket-worker.md` and follow it", plus the ticket number, the integration branch and the notes folder.
2. When a worker is done, check that the acknowledgment is on the ticket, and the report too unless it waits for screenshots. Then a merger subagent merges the ticket branch into the integration worktree, runs the checks and pushes.
3. After the first merge, open the draft pull request to the default branch, with `Closes #<n>` for the spec and for every ticket.
4. Wait for green CI on the draft pull request before the next merge, by the rules in step 6 of the Factory delivery steps. Other workers may keep building. When CI is red, the only next merge is the fix.
5. If a `frontend` ticket's report waits for screenshots, take them yourself from the integration worktree, as `{{dir}}/screenshots.md` describes but in `<notes folder>/ticket-<n>/`. Add the table to the report file and post it with `gh issue comment <n> --body-file <file> --attach <image>`. Never use `--edit-last`: the user's own comments come from the same account, so it can overwrite one.
6. Comment on the spec, starting with `> *Written by an AI agent.*`: the ticket finished and what now works, the CI result, tickets done out of the total, and what comes next.
7. If a worker cannot finish its ticket, give it to one fresh worker with what went wrong. If that fails too, build the tickets that do not depend on it, then stop: leave the pull request a draft and tell the user. The steps below need every ticket merged, because the merge closes them all.

**Finish**
1. Review the integration branch with `code-review`. The fixed point is `origin/<default branch>`; the spec is the spec issue and its tickets. Apply the review rules of the Factory delivery steps: one worker fixes the findings of a round, and the next review covers only its commits, for at most two rounds.
2. Write the final pull request body with the `pr` skill, plus the `## Review` section. Its Evidence section has the screenshot tables of all `frontend` tickets, attached again from the notes folder.
3. Mark the pull request ready and wait for green CI on its latest commit.
4. Post the final comment on the spec before you merge, because the merge closes the spec: what now works, the tickets done, the review result, the CI result, and a link to the pull request. If the merge then fails, say so in another comment.
5. Merge without asking: `gh pr merge <pr> --merge --match-head-commit <commit that passed>`. The merge commit keeps each ticket's history; use `--squash` if the repository does not allow merge commits.
6. Confirm that the spec and all tickets are closed. Update the About section if `{{dir}}/readme.md` calls for it.
7. Clean up what this run created: every ticket, fix and integration worktree, their local and remote branches, and the notes folder. Keep anything with uncommitted work, and tell the user.
