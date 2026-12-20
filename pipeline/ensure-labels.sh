#!/usr/bin/env bash
# Creates the Factory labels that the repository in the current directory does not have yet.
set -euo pipefail

repo=$(gh repo view "$(git remote get-url origin)" --json url --jq .url)
existing=$(gh label list --repo "$repo" --limit 1000 --json name --jq '.[].name')

while IFS='|' read -r name color description; do
  # GitHub treats label names as equal when only their case differs.
  grep -qixF -- "$name" <<<"$existing" || gh label create "$name" --repo "$repo" --color "$color" --description "$description"
done <<'LABELS'
frontend|1d76db|Changes what users see
backend|5319e7|Server-side behaviour
database|006b75|Schema, queries or migrations
ci|bfd4f2|Build, test and release automation
infra|c5def5|Hosting, deployment and configuration
docs|0075ca|Documentation
P1|b60205|Urgent
P2|d93f0b|High priority
P3|fbca04|Normal priority
P4|c2e0c6|Someday
bug|d73a4a|Something is broken
enhancement|a2eeef|New feature or improvement
spec|3e4b9e|Parent of implementation tickets
LABELS
