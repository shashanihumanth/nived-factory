Factory additions to this setup, for a GitHub tracker:

- **Labels:** read `{{dir}}/labels.md`, include its table in `docs/agents/triage-labels.md`, and create the labels.
- **CI:** look in `.github/workflows` for a workflow that runs on pull requests. If there is none, offer to add a basic one with the repository's own typecheck, lint, test and build commands. If the user declines, record `CI: declined by the user` in `docs/agents/issue-tracker.md`.

Next command: `/grill-with-docs`, or `/wayfinder` for something too large for one session.
