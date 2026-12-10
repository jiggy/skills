#!/usr/bin/env bash
# Run only in read-only CI, after checkout of the locked sources.
set -euo pipefail
catalog="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export DO_NOT_TRACK=1
export CI=1
export npm_config_ignore_scripts=true
mkdir -p "$work/all" "$work/single"
skills_cli() {
  npm exec --yes --package=skills@1.10.1 -- skills "$@"
}
# Copy the published skills to an isolated local catalog, not the source cache
# or repository-internal tooling. This matches the root's public skill layout.
mkdir -p "$work/catalog"
cp -R "$catalog/skills" "$work/catalog/skills"
names="$(node --input-type=module -e 'import { readFileSync } from "node:fs"; console.log(Object.keys(JSON.parse(readFileSync(process.argv[1])).skills).sort().join(" "))' "$catalog/sources.json")"
(
  cd "$work/all"
  skills_cli add "$work/catalog" --list
  skills_cli add "$work/catalog" --skill '*' --agent codex --copy --yes
  for name in $names; do
    diff -r "$catalog/skills/$name" ".agents/skills/$name"
  done
  test "$(find .agents/skills -mindepth 1 -maxdepth 1 -type d | wc -l)" -eq "$(wc -w <<< "$names")"
)
for name in $names; do
  owner="$(node --input-type=module -e 'import { readFileSync } from "node:fs"; console.log(JSON.parse(readFileSync(process.argv[1])).skills[process.argv[2]].repository.split("/")[1])' "$catalog/sources.json" "$name")"
  mkdir -p "$work/single/$name/catalog" "$work/single/$name/owner"
  (
    cd "$work/single/$name/catalog"
    skills_cli add "$work/catalog" --skill "$name" --agent codex --copy --yes
    test "$(find .agents/skills -mindepth 1 -maxdepth 1 -type d | wc -l)" -eq 1
  )
  (
    cd "$work/single/$name/owner"
    skills_cli add "$catalog/.sources/$owner/skills/$name" --skill "$name" --agent codex --copy --yes
  )
  diff -r "$work/single/$name/owner/.agents/skills/$name" "$work/single/$name/catalog/.agents/skills/$name"
done
echo 'Installer discovery, selective installation and complete copy parity passed.'
