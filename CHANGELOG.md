# Changelog

The three packages share one version.

## 0.1.1

- **elili-view**: a graph with a node of kind `group` was refused with an obscure
  error. No kind is reserved any more.
- **elili-view**: without WebGL, a search no longer replaces the message that says
  so.

`elili-core` and `elili-graphology` are unchanged.

## 0.1.0

First public release.

- **elili-core**: graphs, levels, provenance, selection and evidence, with
  validation. No dependency.
- **elili-graphology**: conversion to Graphology, in which links between the same
  two nodes are drawn as one that keeps every original whole, and a ForceAtlas2
  layout that gives the same result each time, in a Web Worker in a browser.
- **elili-view**: descent by level and by folder, search, filters, evidence and
  provenance of each node and link, and a notice of what a view leaves out. As a
  module, or as one script.
