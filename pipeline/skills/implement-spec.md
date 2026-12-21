Factory additions to this skill, for a GitHub tracker. They replace the skill's steps where they differ. You coordinate from the original checkout: subagents write the code, and you own the pull request, the spec comments and the merge.

**Start**
1. Create the integration branch `spec-<n>-<short-slug>` and its worktree as in step 1 of the Factory delivery steps, push it, and call `exit_worktree` to return to the original checkout.
2. Create the notes folder `$(git rev-parse --path-format=absolute --git-common-dir)/factory/spec-<n>`. It is the skill's directory for exploration notes, because the sandbox blocks writing outside the workspace.
3. If an integration branch or comments on the spec show an earlier run, continue from them.
4. Check that the languages and tools the spec needs are installed, as the Factory delivery steps describe under "Missing language or tool". Do this before you start any worker, because each of them would fail.
5. Collect the rules for commits that `AGENTS.md`, `CONTRIBUTING.md`, the spec or any ticket sets, such as a sign-off, and put them in the brief of every worker and merger, also when the check for them comes in a later ticket. Never rewrite or force-push the integration branch. If a check cannot pass without that, stop and ask the user.
6. If Docker is installed, save the output of `docker ps -a`, `docker volume ls` and `docker image ls` in the notes folder.
7. If any ticket is `frontend`, read `{{dir}}/design.md`. When the spec needs a look and none is settled, stop before you start any worker and tell the user to run `/impeccable shape`.

**Each ticket**
1. Before the first ticket, read every ticket's blockers from the tracker: `gh api repos/{owner}/{repo}/issues/<n>/dependencies/blocked_by --jq '[.[].number]'`, or the "Blocked by" line of the ticket when it has none there. Never guess the order from what a ticket is about. A ticket is ready only when each of its blockers is merged into the integration branch or was closed before this run. Tickets of this run stay open on GitHub until the end, so an open blocker may already be done.
2. Take ready tickets in priority order, `P1` first. Start a worker for each with this brief: "Read `{{dir}}/ticket-worker.md` and follow it", plus the ticket number, the integration branch and the notes folder.
3. When a worker is done, check that the acknowledgment is on the ticket, and run `bash "{{dir}}/post-report.sh" --check <n>` for the report. A `frontend` ticket with 0 images needs its screenshots, or the reason why there are none. If the check fails, post the report again from its file with `bash "{{dir}}/post-report.sh" <n> <file>`. Never use `--edit-last`: the user's own comments come from the same account, so it can overwrite one. Then a merger subagent merges the ticket branch into the integration worktree, runs the checks and pushes.
4. After the first merge, open the draft pull request to the default branch, with `Closes #<n>` for the spec and for every ticket.
5. Wait for green CI on the draft pull request before the next merge, by the rules in step 6 of the Factory delivery steps. Other workers may keep building. When CI is red, the only next merge is the fix.
6. Comment on the spec, starting with `> *Written by an AI agent.*`: the ticket finished and what now works, the CI result, tickets done out of the total, and what comes next.
7. If a worker cannot finish its ticket, give it to one fresh worker with what went wrong. If that fails too, build the tickets that do not depend on it, then stop: leave the pull request a draft and tell the user. The steps below need every ticket merged, because the merge closes them all.
8. Once the look ticket is merged, review it as `{{dir}}/design-review.md` describes before you start another `frontend` ticket, because they all copy it. Other tickets may keep going.

**Finish**
1. If the spec has `frontend` tickets, review the finished interface as `{{dir}}/design-review.md` describes. Skip this if nothing that users see changed since the review of the look ticket.
2. Review the integration branch with `code-review`. The fixed point is `origin/<default branch>`; the spec is the spec issue and its tickets. Apply the review rules of the Factory delivery steps: one worker fixes the findings of a round, and the next review covers only its commits, up to the limit in those rules.
3. Write the final pull request body with the `pr` skill, plus the `## Review` section. Its Evidence section has the screenshot tables of all `frontend` tickets, attached again from the notes folder.
4. Mark the pull request ready and wait for green CI on its latest commit.
5. Post the final comment on the spec before you merge, because the merge closes the spec: what now works, the tickets done, the results of both reviews, the CI result, and a link to the pull request. If the merge then fails, say so in another comment.
6. Merge without asking: `gh pr merge <pr> --merge --match-head-commit <commit that passed>`. The merge commit keeps each ticket's history; use `--squash` if the repository does not allow merge commits.
7. Check the workflows that the merge started, as step 7 of the Factory delivery steps describes. Confirm that the spec and all tickets are closed. Update the About section if `{{dir}}/readme.md` calls for it.
8. Clean up what this run created: every ticket, fix and integration worktree, their local and remote branches, and the notes folder. Before you delete the notes, compare Docker's containers, volumes and images with the lists saved there. Remove what this run created, and tell the user about anything new that you cannot trace to it. Keep anything with uncommitted work, and tell the user.
