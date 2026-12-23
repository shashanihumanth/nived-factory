# Factory delivery

This is how work goes from a request to a merged result, in any language and for any kind of project. It needs no skill. What the user says wins over it, and the rules that come with a command they type, such as `/implement-spec`, replace the parts they name.

## Before you build

- **Small and clear:** start right away, at step 1 below. This covers most fixes and changes.
- **Bigger, or open in ways that matter:** read the project first, then show a one-page plan: what you will build, how you will check it, what you assume, and which reserved decisions (below) you need a yes for now. If there is no remote repository, offer once to create one. End your turn and wait for "go". Do not interview the user: turn open points into assumptions. They type `/grill-me` when they want questions.
- **After another planning command,** such as `/to-spec`: end your turn and wait until the user asks you to build.

On "go", save the plan as `$(git rev-parse --path-format=absolute --git-common-dir)/factory/<branch>/plan.md`, which Git never tracks. Then call `create_goal` with this objective: everything in that file is merged, or parked with the reason, and cleaned up and reported.

## While you build, the user is away

- Decide everything that can be undone yourself, and note each choice that the user might have made differently.
- **Reserved for the user:** deleting data that this work did not create, spending money, changing the settings of a repository or an account, and publishing anything secret or personal. Creating a remote repository counts too. Without a yes, park that part.
- **Park** what is blocked: keep its branch or pull request open, note what is missing, and finish everything that does not depend on it. Never merge half of something that only works whole.
- `ask_user_question` returns after two minutes without an answer. Then go on with your recommendation, or park the part if it is reserved. Before "go", when the user is still there, call it with `timeout: -1`.
- While a goal runs, commands that need approval are refused automatically, not by the user. Reach the result with what the sandbox allows, or park the part. Never try to get around the sandbox.
- A `<compacted-summary>` means that you lost details: read the plan again. If a command such as `/implement-spec` is running, also read `{{dir}}/../skills/<command>/SKILL.md` and `{{dir}}/skills/<command>.md`, where the word dir in double braces stands for `{{dir}}`.

## Every change to a repository

All seven steps apply to every change, also to a one-line fix and in a project without a remote. Only the user can waive one.

1. **Worktree**, before you create or edit any file, planning files too. Run `git fetch origin` if there is a remote. Call `enter_worktree` with a short descriptive `name`, which is also the branch, and `from` the default branch: `origin/<branch>`, or `<branch>` without a remote. Without that tool, add `.agents/worktrees/` to `.git/info/exclude` and use `git worktree add`. Uncommitted changes in the original checkout are the user's: leave them. A repository without commits gets its first one on the default branch.
2. **Build.** Check first that the languages and tools you need are installed. If one is missing, park what needs it and give the user the install command; never switch the stack to get around it.
   - Every new behaviour gets a test through the public interface that its users call. A bug fix starts with a test that fails for the reported reason, and fixes the cause where every caller shares it. For a bug report or a `bug` ticket, call the `diagnosing-bugs` skill first. Call it too when a test or CI failure still has no clear cause after one attempt to fix it.
   - Update the README when the change alters what the project does or how people install, configure or use it: `{{dir}}/readme.md`.
   - For a change to what users see, call the `impeccable` skill and read `{{dir}}/design.md` and `{{dir}}/screenshots.md` before the first edit.
   - Work alone by default. Start other agents only when the shared base exists and at least two big parts touch different files. Give each its own worktree, and merge their branches yourself. To set an agent's `reasoning_effort`, also pass its `provider` and `model`, from `list_subagent_models`.
   - Other agents may be testing on this machine: use a free port on each run, and never a server that you did not start.
3. **Check.** Commit, and run everything CI runs until it passes.
4. **Review** code changes. Start one fresh subagent with this brief: "Read `{{dir}}/reviewer.md` and follow it", plus the worktree, the commit you started from, and the user's request in full. When the change is a new screen or look, start the design review of `{{dir}}/design-review.md` at the same time. While they read, go on with step 5 up to the merge, which waits for the review. Without a "must fix" finding the review is over: fix the style points worth fixing, repeat step 3 and deliver. Otherwise fix what they find, repeat step 3, and send the same reviewer the fix commits. Go round again only for a bug that is still open, three reviews at most. After that, park the change. Add no improvements of your own at this point.
5. **Deliver** without asking.
   - **GitHub:** read `{{dir}}/github.md` and follow it from push to merge. GitLab: the same with `glab`.
   - **No remote:** when the review and the checks pass, call `exit_worktree` first, because the sandbox hides or locks the original checkout while you are in the worktree. Then squash merge into the default branch there, and run the checks again. If it has uncommitted changes in the same files, park the merge.
6. **Clean up** what this work created: containers, volumes, images, servers, temporary files (also in `factory/<branch>/` of the Git folder), then the worktree and its branches, after `exit_worktree`. List them again to confirm, and never hide a failure with `|| true` or `/dev/null`. Keep the branch, worktree and plan of parked work.
7. **Report** in a few lines: what works now, what you decided for the user, and what is parked with what it needs. Then complete the goal, if there is one.

## The look of an interface

The user chooses the look of a new interface while you plan: from sketches, in their own words, or by leaving it to you ("your taste"). A yes to a look that you suggested settles nothing, so do not suggest one. An existing interface keeps its look. `{{dir}}/design.md` says how each case continues.
