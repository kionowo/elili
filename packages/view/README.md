# Elili View

Explores a large graph level by level, with the evidence and the provenance
behind each link. Drawn by [Sigma](https://www.sigmajs.org/) in WebGL.

```sh
npm install elili-view
```

```ts
import { mount } from "elili-view";

const view = mount(element, { graph, provider });
await view.setLevel("file", "unit:app"); // the children of one node
await view.focus({ type: "node", id: "file:app/main.py" });
view.destroy();
```

`element` needs a height. `graph` is a `LeveledGraph` of
[`elili-core`](https://github.com/kionowo/elili/tree/main/packages/core). A graph that is not valid is not drawn:
the page says why.

Without a bundler, one script does the same and defines `window.Elili`:

```html
<div id="view" style="height: 100vh"></div>
<script src="https://unpkg.com/elili-view@0.1.1/dist/elili-view.min.js"></script>
<script>
  Elili.mount(document.getElementById("view"), { graph });
</script>
```

## Finding one's way

- **Levels:** double-click a node, or *Open* in its sheet, to see its children.
  Neighbours outside stay as grey nodes. The breadcrumb and `Backspace` go back
  up.
- **Search** finds a node by name or id at any level loaded; `Enter` opens the
  first result.
- **Selection:** what leaves a node and what reaches it are coloured apart, and
  each can be switched off. *Only linked* hides the rest.
- **Folders:** *Browse by folder* shows one folder at a time: its own nodes, one
  bubble per subfolder, and a grey `↗` bubble per outside folder linked with it.
  It is offered above 30 nodes that have an `attributes.group`, read as a path.
- **Filters:** by `kind`, by the links' `attributes.resolution`, and nodes whose
  `attributes.test` is `true`; *Colour by group*, *Hide unlinked*, *Center on
  click*.
- **What is missing is said:** a chip sums up, and opens, the levels that are
  `partial` and these attributes of the graph's provenance: `complete: false`,
  `skippedFileCount`, `partialAnalysisCount`, `callCoverage`.
- **Waiting:** a bar follows a level being loaded and arranged.

## Answering the viewer

`provider` is an `EvidenceProvider`. `loadLevel` is asked for a level that has no
`model`, and for the children of a node when its level is `partial`. `describe`
returns the sections shown for a node or a link. An optional `search(query)`,
returning `{ levelId, node }[]`, extends the search to what is not loaded.
Without a provider, the element's own attributes are shown.

Links in what it returns open only for `http`, `https`, `file` and
`vscode://file/`.

## What a line stands for, and what it does not prove

Links between the same two nodes are drawn as one line, and so are the links a
folder bubble or a border node gathers. None is lost: selecting the line lists
every link behind it, in both directions, twenty at a time, each with its own ends, kind, attributes
and provenance.

**The display is not a cryptographic proof.** It shows what the data declares.
Nothing is signed, hashed or checked here: whoever can change the data or the
page can change what is drawn. To prove where a graph comes from or that it is
intact, verify the data itself, outside this viewer.

## Needs

WebGL 2. A strict `Content-Security-Policy` must allow `worker-src blob:` and
inline styles. The interface is in English.

## Measured

On a GeForce GTX 1070, in a desktop browser:

| Graph | |
| --- | --- |
| 61,512 nodes, 90,419 links: first drawing | 2.5 s |
| the same, moved around | 60 images/s |
| the same, fully arranged (processor only) | 116 s |

The standalone script is 130 KiB gzipped; the build refuses more than 200.
A view that draws more than 5,000 lines does not let them be clicked.

Apache-2.0. The standalone script holds MIT-licensed code: see `THIRD_PARTY.md`.
