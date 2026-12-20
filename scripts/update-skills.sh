#!/usr/bin/env bash
# Replaces skills/ with the published text of the pinned releases below. To update, change a tag and run it.
set -euo pipefail

mattpocock_tag=v1.3.2
impeccable_tag=skill-v4.13.19

cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git -c advice.detachedHead=false clone -q --depth 1 --branch "$mattpocock_tag" https://github.com/mattpocock/skills "$work/mattpocock"
git -c advice.detachedHead=false clone -q --depth 1 --branch "$impeccable_tag" https://github.com/pbakaus/impeccable "$work/impeccable"

mkdir "$work/skills" "$work/licenses"
# The plugin manifest lists exactly the skills its author publishes.
jq -r '.skills[]' "$work/mattpocock/.claude-plugin/plugin.json" | while read -r skill; do
  cp -R "$work/mattpocock/$skill" "$work/skills/"
done
cp -R "$work/impeccable/.dsh/skills/impeccable" "$work/skills/"
cp "$work/mattpocock/LICENSE" "$work/licenses/mattpocock-skills.txt"
cp "$work/impeccable/LICENSE" "$work/licenses/impeccable.txt"
cp "$work/impeccable/NOTICE.md" "$work/licenses/impeccable-notice.md"

rm -rf skills licenses
mv "$work/skills" "$work/licenses" .
