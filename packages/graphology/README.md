# Elili Graphology

Turns an [`elili-core`](https://github.com/kionowo/elili/tree/main/packages/core) `GraphModel` into a
[Graphology](https://graphology.github.io/) graph, and arranges it with
ForceAtlas2: the same graph gives the same drawing.

```sh
npm install elili-graphology
```

```ts
import { layoutLevel, toGraphology } from "elili-graphology";

const units = await layoutLevel(toGraphology(unitModel));
// Children start next to their parent.
const files = await layoutLevel(toGraphology(fileModel), { anchors: units, signal });
```

## `toGraphology(model)`

A directed graph carrying `kind`, `label`, `weight`, `parentId`, `attributes`
and `provenance` as Graphology attributes. Edges between the same two nodes, in
the same direction, are drawn as one: weights are added (a missing one counts 1)
and `merged` holds every original edge whole, with its own `kind`, `attributes`
and `provenance`. The merged edge keeps `kind` only when all of them share it,
and copies nothing else from any of them. A dangling
edge or a duplicate id throws `GraphValidationError`, with the `validateGraph`
issues.

## `layoutLevel(graph, options)`

Returns positions by node id and leaves the graph untouched.

- Starting positions are derived from a hash of each id, so the same input
  gives the same output.
- `anchors`: a child starts next to its parent. After the iterations, the
  level as a whole is translated back onto the anchors; ForceAtlas2 is free to
  move each node within it.
- Attraction grows with the logarithm of the edge weight.
- Barnes-Hut is on above 500 nodes. `iterations` defaults to 500, 200, 100 or
  60 depending on the size.
- In a browser it runs in a Web Worker created from a Blob URL (a strict
  `Content-Security-Policy` must allow `worker-src blob:`). Under Node it runs
  synchronously, in slices.
- `onProgress(done, total, positions)` follows the iterations; `positions()`
  gives where the nodes are at that point.
- `signal` cancels it.

## Measure

`npm run bench` arranges an invented graph of 3,000 nodes and 13,000 links in
about 3 s, in Node 26 on an Intel i7-7700.

Apache-2.0.
