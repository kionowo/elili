# Elili Core

A small TypeScript contract for graphs seen at several levels, with the
provenance and the evidence behind them. It has no dependency, and knows of no
renderer, layout or product.

```sh
npm install elili-core
```

## Graphs

A `GraphModel` is a list of nodes and a list of links, each with an `id` and a
`kind` of your choosing, and optionally a `label`, `attributes` and a
`provenance`: who produced it, from which snapshot, when, from what source.
Provenance is a declaration. Nothing here verifies it.

```ts
import { createGraphIndex, validateGraph, type GraphModel } from "elili-core";

const model: GraphModel = {
  id: "paths",
  nodes: [{ id: "a", kind: "place" }, { id: "b", kind: "place" }],
  edges: [{ id: "1", source: "a", target: "b", kind: "path", provenance: { producer: "survey" } }],
};

validateGraph(model); // [] : no duplicate id, no link to a missing node
createGraphIndex(model).outgoingByNodeId.get("a"); // the links leaving "a"
```

`reduceGraphSelection` is a pure reducer for what is selected, hovered and
focused, for a view of your own.

## Levels

A `LeveledGraph` shows one graph at several resolutions, from the coarsest
level to the finest. A node of a finer level names its parent in the level
above with `parentId`. A level whose `model` is absent is not loaded yet; a
level with `partial: { shown, total }` holds only some of its nodes.
`validateLeveledGraph` checks the structure (`missing-parent`,
`parent-on-top-level`, `duplicate-level-id`, `inconsistent-partial`).
It does not run `validateGraph` on each level: call it for that.

```ts
import { validateLeveledGraph, type LeveledGraph } from "elili-core";

const graph: LeveledGraph = {
  id: "system",
  levels: [
    { id: "groups", label: "Groups", model: { id: "g", nodes: [{ id: "g1", kind: "group" }], edges: [] } },
    { id: "members", label: "Members", partial: { shown: 1, total: 40 }, model: {
      id: "m",
      nodes: [{ id: "m1", kind: "item", parentId: "g1" }],
      edges: [],
    } },
  ],
};

validateLeveledGraph(graph); // []
```

## Evidence

An `EvidenceProvider` is how a product feeds a view on demand: `loadLevel`
returns the graph of a level (optionally only the children of one parent
node), and `describe` returns the evidence for a node or an edge as titled
sections of rows (`label`, `value`, optional `href`).

```ts
import type { EvidenceProvider } from "elili-core";

const provider: EvidenceProvider = {
  loadLevel: async (levelId, parentId) => fetchGraph(levelId, parentId),
  describe: async (ref) => [
    { title: "Origin", rows: [{ label: "id", value: ref.id, href: `https://example.test/${ref.id}` }] },
  ],
};
```

## With it

[`elili-graphology`](https://github.com/kionowo/elili/tree/main/packages/graphology) arranges such a graph, and
[`elili-view`](https://github.com/kionowo/elili/tree/main/packages/view) shows it. Apache-2.0.
