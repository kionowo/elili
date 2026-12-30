#!/usr/bin/env bash
# Installs the three packed packages in an empty project and uses them as a
# reader of the documentation would: from Node, bundled, and typed.
#
# usage: scripts/smoke.sh [folder of the tarballs]   (packs them when omitted)
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
packs=${1:-}
if [ -z "$packs" ]; then
  packs="$work/packs"
  mkdir "$packs"
  (cd "$root" && npm run build --silent >/dev/null && npm pack --silent --ignore-scripts --workspaces --pack-destination "$packs" >/dev/null)
fi
packs=$(cd "$packs" && pwd)

for tarball in "$packs"/*.tgz; do
  held=$(tar -tzf "$tarball")
  for file in LICENSE NOTICE README.md dist/index.js dist/index.d.ts; do
    grep -qx "package/$file" <<<"$held" || { echo "$file is not in $tarball"; exit 1; }
  done
  if grep -E "^package/(src|bench|demo|\.)|__tests__" <<<"$held"; then echo "repository files in $tarball"; exit 1; fi
done
held=$(tar -tzf "$packs"/elili-view-*.tgz)
for file in THIRD_PARTY.md dist/elili-view.min.js; do
  grep -qx "package/$file" <<<"$held" || { echo "$file is not in elili-view"; exit 1; }
done

mkdir "$work/project" && cd "$work/project"
npm init -y >/dev/null
npm install --silent --ignore-scripts --no-audit --no-fund "$packs"/*.tgz
cat >use.mjs <<'JS'
import assert from "node:assert";
import { validateGraph } from "elili-core";
import { layoutLevel, toGraphology } from "elili-graphology";
const link = (id, producer) => ({ id, source: "a", target: "b", kind: "x", provenance: { producer } });
const model = { id: "g", nodes: [{ id: "a", kind: "n" }, { id: "b", kind: "n" }], edges: [link("1", "p"), link("2", "q")] };
assert.deepEqual(validateGraph(model), []);
const graph = toGraphology(model);
assert.deepEqual(graph.getEdgeAttribute("1", "merged").map((edge) => edge.provenance.producer), ["p", "q"]);
assert.deepEqual(await layoutLevel(graph), await layoutLevel(graph));
JS
node use.mjs
cat >use.ts <<'TS'
import type { LeveledGraph } from "elili-core";
import { mount, type EliliView } from "elili-view";
const graph: LeveledGraph = { id: "g", levels: [] };
export const open = (element: HTMLElement): EliliView => mount(element, { graph });
TS
"$root/node_modules/.bin/tsc" --noEmit --strict --module nodenext --target es2022 --lib es2022,dom use.ts
"$root/node_modules/.bin/esbuild" use.ts --bundle --format=esm --outfile=used.js --log-level=error
echo "installed, run, typed and bundled: $(cd "$packs" && ls ./*.tgz | tr '\n' ' ')"
