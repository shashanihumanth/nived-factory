Factory additions to this skill, for a GitHub tracker. They replace the skill's steps where they differ. You coordinate from the original checkout: subagents write the code, and you own the integration branch, the pull request, the spec comments and the merge.

**Before the user leaves.** If one of these fails, tell the user what to do, end your turn and wait:
- The languages and tools the spec needs are installed. Give the command that installs a missing one: every worker would fail without it.
- If any ticket is `frontend`, read `{{dir}}/design.md`. When the spec needs a look and none is settled, the user runs `/impeccable shape`.

Then call `create_goal`: every ticket of the spec is merged, or parked with the reason, and cleaned up and reported. From now on the user is away: the Factory delivery steps say what you decide, what you park and what is reserved.

**Start**
1. Create the integration branch `spec-<n>-<short-slug>` and its worktree as in step 1 of the Factory delivery steps, push it, and call `exit_worktree` to return to the original checkout.
2. Create the notes folder `$(git rev-parse --path-format=absolute --git-common-dir)/factory/spec-<n>`. It is the skill's directory for exploration notes, because the sandbox blocks writing outside the workspace.
3. If an integration branch or comments on the spec show an earlier run, continue from them.
4. Collect the rules for commits that `AGENTS.md`, `CONTRIBUTING.md`, the spec or any ticket sets, such as a sign-off, and put them in the brief of every worker, also when the check for them comes in a later ticket. Never rewrite or force-push the integration branch. If a check cannot pass without that, park what depends on it.
5. If Docker is installed, save the output of `docker ps -a`, `docker volume ls` and `docker image ls` in the notes folder.
6. Question each blocker once: does the ticket need something that the blocker creates? Where it plainly does not, start the ticket without waiting and note that on the spec.

**Each ticket**
1. Before the first ticket, read every ticket's blockers from the tracker: `gh api repos/{owner}/{repo}/issues/<n>/dependencies/blocked_by --jq '[.[].number]'`, or the "Blocked by" line of the ticket when it has none there. Never guess the order from what a ticket is about. A ticket is ready only when each of its blockers is merged into the integration branch or was closed before this run. Tickets of this run stay open on GitHub until the end, so an open blocker may already be done.
2. Take ready tickets in priority order, `P1` first. Start a worker for each with this brief: "Read `{{dir}}/ticket-worker.md` and follow it", plus the ticket number, the integration branch and the notes folder.
3. When a worker is done, check that the acknowledgment is on the ticket, and run `bash "{{dir}}/post-report.sh" --check <n>` for the report. A `frontend` ticket with 0 images needs its screenshots, or the reason why there are none. If the check fails, post the report again from its file with `bash "{{dir}}/post-report.sh" <n> <file>`. Never use `--edit-last`: the user's own comments come from the same account, so it can overwrite one. Then merge it yourself: enter the integration worktree by its `name`, without `from`, merge every ticket branch that is finished by now, one after the other, run the checks once, push, and leave the worktree. If the checks fail, find the ticket that caused it and have its worker fix it. Never start a separate agent for a merge.
4. After the first merge, open the draft pull request to the default branch, with `Closes #<n>` for the spec and for every ticket.
5. Each push starts CI on the draft pull request. Do not wait for it before you start the next ready tickets. Read its result before the next merge, by the rules in `{{dir}}/github.md`. When it is red, the only next merge is the fix.
6. After each merge, comment on the spec. Start with `> *Written by an AI agent.*` and "Tickets #<n> and #<n> are merged into `<branch>`.", which the dashboard reads. Then what now works, the CI result, tickets done out of the total, and what comes next.
7. If a worker cannot finish its ticket, give it to one fresh worker with what went wrong. If that fails too, build the tickets that do not depend on it, then park it: leave the pull request a draft and report what is missing. The steps below need every ticket merged, because the merge closes them all.
8. Once the look ticket is merged, review it as `{{dir}}/design-review.md` describes before you start another `frontend` ticket, because they all copy it. Other tickets may keep going.

**Finish**
1. If the spec has `frontend` tickets, review the finished interface as `{{dir}}/design-review.md` describes. Skip this if nothing that users see changed since the review of the look ticket.
2. Review the integration branch as step 4 of the Factory delivery steps describes, instead of with `code-review`. Its start is `origin/<default branch>`; the request is the spec issue and its tickets. Run it at the same time as the design review, and have one worker fix the findings of both.
3. Write the final pull request body with the sections of `{{dir}}/github.md`. If the spec has `frontend` tickets, its Evidence section shows at most 6 images of the finished interface, without a "before": the main screens at desktop size, and the most important one at mobile size. Take them from the last design review, or from the newest ticket that shows the screen if that review was skipped. Below them, link each `frontend` ticket, whose report has its full before and after table.
4. Mark the pull request ready and wait for green CI on its latest commit.
5. Post the final comment on the spec before you merge, because the merge closes the spec: what now works, the tickets done, the results of both reviews, the CI result, and a link to the pull request. If the merge then fails, say so in another comment.
6. Merge without asking: `gh pr merge <pr> --merge --match-head-commit <commit that passed>`. The merge commit keeps each ticket's history; use `--squash` if the repository does not allow merge commits.
7. Check the workflows that the merge started, as `{{dir}}/github.md` describes. Confirm that the spec and all tickets are closed. Update the About section if `{{dir}}/readme.md` calls for it.
8. Clean up what this run created: every ticket, fix and integration worktree, their local and remote branches, and the notes folder. Before you delete the notes, compare Docker's containers, volumes and images with the lists saved there. Remove what this run created, and tell the user about anything new that you cannot trace to it. Keep anything with uncommitted work, and tell the user.
