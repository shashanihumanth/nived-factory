#!/usr/bin/env bash
# Posts a ticket's report with every image it shows, then checks the published report.
#   post-report.sh <issue number> <report file>
#   post-report.sh --check <issue number>    checks the last report that is already there
set -euo pipefail

# The paths of images that are files instead of web addresses.
local_images() { { grep -oE '!\[[^]]*\]\([^)]+\)|<img [^>]*>' || true; } | sed -E "s/.*\]\(([^)]+)\)\$/\1/; s/.*src=[\"']([^\"']+).*/\1/" | { grep -vE '^https?://' || true; } | sort -u; }

check() {
  local report broken
  report=$(gh issue view "$1" --repo "$repo" --json comments \
    --jq '[.comments[] | select(.viewerDidAuthor and (.body | contains("## What changed")))] | last | .body // empty')
  [ -n "$report" ] || { echo "FAILED: issue $1 has no report" >&2; return 1; }
  broken=$(local_images <<<"$report")
  [ -z "$broken" ] || { printf 'FAILED: the report on issue %s shows files that were never uploaded:\n%s\n' "$1" "$broken" >&2; return 1; }
  echo "The report on issue $1 is published, with $(grep -o 'github.com/user-attachments/' <<<"$report" | wc -l | tr -d ' ') uploaded images."
}

[ $# = 2 ] || { sed -n '2,4s/^# //p' "$0" >&2; exit 2; }
# Named in every call, because the report may be saved outside the repository.
repo=$(gh repo view "$(git remote get-url origin)" --json url --jq .url)
if [ "$1" = --check ]; then check "$2"; exit; fi

grep -q '^## What changed' "$2" || { echo "FAILED: $2 does not follow the report template in ticket-comments.md" >&2; exit 1; }
if grep -q '<img ' "$2"; then echo 'FAILED: write images as ![name](./path), because gh does not upload HTML ones' >&2; exit 1; fi
attach=()
while IFS= read -r image; do
  [ -z "$image" ] || attach+=(--attach "$image")
done <<<"$(local_images <"$2")"
# From the report's folder, because its image paths start there.
cd "$(dirname "$2")"
gh issue comment "$1" --repo "$repo" --body-file "$(basename "$2")" ${attach[@]+"${attach[@]}"}
check "$1"
