#!/usr/bin/env bash
# Turns on GitHub's free protections for the repository in the current directory. The arguments are the CI checks
# that must pass before a merge. Safe to run again: it updates the ruleset it created.
set -uo pipefail

ruleset='Protect default branch'
url=$(git remote get-url origin) && slug=$(gh repo view "$url" --json nameWithOwner --jq .nameWithOwner) || exit 1
visibility=$(gh repo view "$slug" --json visibility --jq .visibility) || exit 1
repo="repos/$slug"
failed=0

# Runs one change and reports it; a failure does not stop the others.
turn_on() {
  local label=$1 output
  shift
  if output=$(gh api --silent "$@" 2>&1); then
    echo "on: $label"
  else
    echo "FAILED: $label: $output"
    failed=1
  fi
}

turn_on 'dependency alerts' -X PUT "$repo/vulnerability-alerts"
turn_on 'dependency fix pull requests' -X PUT "$repo/automated-security-fixes"
turn_on 'read-only workflow token by default' -X PUT "$repo/actions/permissions/workflow" \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false

if [ "$visibility" != PUBLIC ]; then
  echo 'skipped: the other protections need a public repository or a paid plan'
  exit "$failed"
fi

turn_on 'secret scanning with push protection' -X PATCH "$repo" \
  -f 'security_and_analysis[secret_scanning][status]=enabled' \
  -f 'security_and_analysis[secret_scanning_push_protection][status]=enabled'
turn_on 'private vulnerability reports' -X PUT "$repo/private-vulnerability-reporting"
turn_on 'approval before workflows run for outside contributors' -X PUT \
  "$repo/actions/permissions/fork-pr-contributor-approval" -f approval_policy=all_external_contributors
turn_on 'CodeQL code scanning' -X PATCH "$repo/code-scanning/default-setup" -f state=configured

if ! id=$(gh api "$repo/rulesets" --jq ".[] | select(.name == \"$ruleset\") | .id"); then
  echo 'FAILED: protected default branch: could not read the existing rulesets'
  exit 1
fi
body=$(jq -n --arg name "$ruleset" '{
  name: $name, target: "branch", enforcement: "active",
  conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
  rules: ([
    { type: "deletion" },
    { type: "non_fast_forward" },
    { type: "pull_request", parameters: {
      required_approving_review_count: 0, dismiss_stale_reviews_on_push: false, require_code_owner_review: false,
      require_last_push_approval: false, required_review_thread_resolution: false } }
  ] + if $ARGS.positional == [] then [] else [
    { type: "required_status_checks", parameters: {
      strict_required_status_checks_policy: false,
      required_status_checks: [$ARGS.positional[] | { context: . }] } }
  ] end)
}' --args "$@") || exit 1
target=(-X POST "$repo/rulesets")
[ -z "$id" ] || target=(-X PUT "$repo/rulesets/$id")
turn_on "protected default branch, required checks: ${*:-none}" "${target[@]}" --input - <<<"$body"
exit "$failed"
