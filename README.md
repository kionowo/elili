# Elili

Explore a large graph level by level, and see what each line of it rests on.

Elili is three small TypeScript packages. They know nothing of what your graph
is about: you describe its nodes, its links and its levels, and answer the
viewer's questions about them.

| Package | What it does |
| --- | --- |
| [`elili-core`](packages/core) | The contract: graphs, levels, provenance, evidence, validation. No dependency |
| [`elili-graphology`](packages/graphology) | Converts a graph to [Graphology](https://graphology.github.io/) and arranges it, the same way every time |
| [`elili-view`](packages/view) | The viewer, drawn by [Sigma](https://www.sigmajs.org/) in WebGL |

```sh
npm install elili-view
```

```ts
import { mount } from "elili-view";

mount(document.getElementById("view")!, {
  graph: {
    id: "team",
    levels: [
      {
        id: "person",
        label: "People",
        model: {
          id: "people",
          nodes: [
            { id: "ada", kind: "person", label: "Ada" },
            { id: "lin", kind: "person", label: "Lin" },
          ],
          edges: [{ id: "1", source: "ada", target: "lin", kind: "reviews", provenance: { producer: "survey" } }],
        },
      },
    ],
  },
});
```

The container needs a height. [The viewer's README](packages/view) has the rest.

## See it

```sh
git clone https://github.com/kionowo/elili && cd elili
npm ci && npm run build
```

Then open `packages/view/demo/index.html`: an invented city, in which two
sources often describe the same path. You can also open a graph file of your
own there; it is read in the page and sent nowhere.

## What it shows, and what it does not prove

Links that share a line are all kept, each with its own attributes and
provenance, and a view that is partial says so. But the data is shown **as
declared**: the display is
[not a cryptographic proof](packages/view/README.md#what-a-line-stands-for-and-what-it-does-not-prove).

## Used by

[muundo](https://github.com/kionowo/muundo): `muundo view` shows the call graph of
a code base with it.

## Contributing, security, licence

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Changes are
in [CHANGELOG.md](CHANGELOG.md). Apache-2.0: see [LICENSE](LICENSE) and
[NOTICE](NOTICE).
