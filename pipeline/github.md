# From push to merge on GitHub

1. **Push** the branch. In a public repository, first read your commits for secrets, as `security.md` describes.
2. **Open the pull request** with these sections, briefly:
   - `## Summary`: what changes for the user, then the main parts of the code.
   - `## Evidence`: the behaviour before and after, as test output or commands with their result. Interface work shows the table from `screenshots.md`.
   - `## Review`: what was found, fixed, and left with the reason. While the review runs, write "In progress".
   - `## Decisions`: what you chose for the user. Leave it out when there is nothing.
   - `Closes #<n>` for each ticket. Copy the ticket's area, priority and type labels.
3. **Wait for green CI:** `gh pr checks <pr> --watch --fail-fast`. Green means that at least one check ran and all of them passed on the latest commit.
   - "No checks reported": CI may not have started, so try again for two minutes. Then look for a conflict with `gh pr view <pr> --json mergeable`, because GitHub starts no checks while there is one.
   - No workflow for pull requests at all: add a basic one, with the project's own checks, to the same pull request. If a workflow skips the files you changed, or `docs/agents/issue-tracker.md` says that the user declined CI, passing local checks count as green.
   - Red: read the reason with `gh run view <run>`, and the log with `gh run view <run> --log-failed`. Fix the cause, push, and wait again. Never turn CI green by removing, skipping or weakening a check. After three failed attempts, park it.
   - A check that never started, for example because of billing or a missing runner, cannot be fixed in code: park it, with what GitHub reported.
   - A conflict, or a default branch that moved since CI ran: merge it into yours, run the checks, push, and wait again. Two changes can each be green and still break each other.
   - CI uses another version of a tool than this machine: let CI test both when the project supports both. A local pass alone does not show that CI's version works.
4. **Protect the default branch** before its first merge from you, when CI now has checks: if `gh api repos/{owner}/{repo}/rulesets --jq '.[].name'` does not list `Protect default branch`, run `protect-repository.sh`, as `security.md` describes, with the checks that ran and passed on this pull request and whose workflow has no `paths:` or `paths-ignore:` filter. Do this only when `docs/agents/issue-tracker.md` has the line `Repository protection: approved by the user`, which setup writes after the user's yes. Without that line, change no settings, merge anyway, and say in your report that the default branch is not protected. Name the required checks in your report.
5. **Merge** as soon as CI is green and the review has nothing left to fix. Add its result to the `## Review` section first: `gh pr merge <pr> --squash --match-head-commit <commit that passed>`.
6. **Watch what the merge started** on the default branch: `gh run list --commit <merge commit>`, then `gh run watch <run>` for each. Do not wait for a run that needs someone's approval; name it in your report. Fix a failure in one new pull request. If it still fails, park it.
7. Call `exit_worktree`, then fast-forward the default branch in the original checkout, if it is checked out there and clean. Update the About section when `readme.md` calls for it: that needs no yes.
