#!/usr/bin/env bash
# Builds the three packages from two clean clones of a commit, in folders of
# different names, and fails unless their tarballs are byte for byte the same.
# Prints the SHA-256 of each, to compare with what a registry serves.
#
# usage: scripts/reproduce.sh [commit]
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
ref=$(git -C "$root" rev-parse "${1:-HEAD}")
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

one() {
  git clone --quiet "$root" "$1/elili"
  cd "$1/elili"
  git checkout --quiet "$ref"
  npm ci --ignore-scripts --no-audit --no-fund --silent
  npm run build --silent >/dev/null
  git diff --exit-code -- packages/view/THIRD_PARTY.md
  mkdir "$1/out"
  npm pack --silent --ignore-scripts --workspaces --pack-destination "$1/out" >/dev/null
  cd "$1/out" && sha256sum -- *.tgz >"$1/sums"
}

mkdir "$work/a" "$work/another-folder"
one "$work/a" & first=$!
one "$work/another-folder" & second=$!
wait "$first"
wait "$second"
diff "$work/a/sums" "$work/another-folder/sums"
echo "commit $ref builds the same twice:"
cat "$work/a/sums"
