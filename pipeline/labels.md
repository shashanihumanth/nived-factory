# Labels

Run `ensure-labels.sh` from the folder of this file once before you apply any of these: `bash "<folder>/ensure-labels.sh"`, inside the repository. It creates the missing ones and leaves existing labels alone.

| Group | Labels | Rule |
|---|---|---|
| Area | `frontend`, `backend`, `database`, `ci`, `infra`, `docs` | One or more |
| Priority | `P1` urgent, `P2` high, `P3` normal, `P4` someday | Exactly one |
| Type | `bug`, `enhancement` | Exactly one |
| Kind | `spec` | Only on a spec, the parent of tickets |

- `frontend` means that the ticket changes what users see. A ticket that cuts through several layers gets every area it touches.
- Propose the labels and show them to the user for approval together with the rest of the ticket.
- These come in addition to the triage roles. Wayfinder maps and tickets keep only their `wayfinder:` labels.
- When you choose the next ticket, take open tickets that are `ready-for-agent`, unblocked and unassigned, in priority order, `P1` first. A ticket is unblocked when `gh api repos/{owner}/{repo}/issues/<n> --jq .issue_dependencies_summary.blocked_by` prints 0 and its "Blocked by" line, if any, names only closed tickets. A `spec` issue is never a ticket to pick up.
