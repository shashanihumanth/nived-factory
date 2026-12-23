Factory additions to this setup, for a GitHub tracker:

- **Labels:** read `{{dir}}/labels.md`, include its table in `docs/agents/triage-labels.md`, and create the labels.
- **CI:** look in `.github/workflows` for a workflow that runs on pull requests. If there is none, offer to add a basic one with the repository's own typecheck, lint, test and build commands. If the user declines, record `CI: declined by the user` in `docs/agents/issue-tracker.md`.
- **README and About:** read `{{dir}}/readme.md`. Offer to create or correct the README and the About section. In a public repository, also offer the missing `LICENSE` and `SECURITY.md`, and ask which license.
- **Security:** read `{{dir}}/security.md`. Show the user what its script turns on, and run it after a yes, once CI has run and you know the names of its checks. After a yes, add the line `Repository protection: approved by the user` to `docs/agents/issue-tracker.md`: if CI does not exist yet, the delivery steps run the script with its checks before their first merge. Ask whether releases will be prepared by automated pull requests, because that needs one more permission. In a public repository, also warn the user if `git config user.email` is a personal address: commits publish it, and GitHub offers a `noreply` address.

Ask about these together with the skill's own questions, with your recommendation for each. Deliver the files as one pull request, run the security script after it is merged, and set About last.

Next command: `/grill-with-docs`, or `/wayfinder` for something too large for one session.
