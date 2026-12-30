import { validateGraph, type GraphEdge, type GraphModel, type GraphValidationIssue } from "elili-core";
import graphology from "graphology";
import type { AbstractGraph as Graph } from "graphology-types";

// graphology is CommonJS and its typings do not describe its default export under NodeNext.
const GraphClass = graphology as unknown as new (options: object) => Graph;

/** Thrown when a model breaks the `validateGraph` rules. */
export class GraphValidationError extends Error {
  constructor(readonly issues: readonly GraphValidationIssue[]) {
    super(issues.map((issue) => issue.message).join("; "));
    this.name = "GraphValidationError";
  }
}

/**
 * Converts a model to a directed Graphology graph.
 *
 * Node and edge fields become Graphology attributes, keyed by their ids.
 * Edges sharing a source and a target are drawn as one, keyed by the first id,
 * whose weight is the sum of theirs (a missing weight counts 1). Its `merged`
 * attribute holds every original edge, whole: id, kind, label, weight,
 * attributes and provenance. `kind` is kept only when all of them share it, and
 * nothing else is: the merged edge never speaks for one of its originals.
 *
 * @throws GraphValidationError on a dangling edge or a duplicate id.
 */
export function toGraphology(model: GraphModel): Graph {
  const issues = validateGraph(model);
  if (issues.length > 0) throw new GraphValidationError(issues);

  const graph = new GraphClass({ type: "directed", allowSelfLoops: true });
  graph.replaceAttributes(defined({ id: model.id, provenance: model.provenance }));
  for (const { id, ...attributes } of model.nodes) graph.addNode(id, defined(attributes));

  const pairs = new Map<string, Map<string, GraphEdge[]>>();
  const groups: GraphEdge[][] = [];
  for (const edge of model.edges) {
    let targets = pairs.get(edge.source);
    if (!targets) pairs.set(edge.source, (targets = new Map()));
    const group = targets.get(edge.target);
    if (group) group.push(edge);
    else {
      const created = [edge];
      targets.set(edge.target, created);
      groups.push(created);
    }
  }

  for (const group of groups) {
    const { id, source, target, ...own } = group[0];
    const attributes =
      group.length === 1
        ? own
        : {
            kind: group.every((edge) => edge.kind === own.kind) ? own.kind : undefined,
            weight: group.reduce((sum, edge) => sum + (edge.weight ?? 1), 0),
            merged: Object.freeze(group),
          };
    graph.addDirectedEdgeWithKey(id, source, target, defined(attributes));
  }

  return graph;
}

function defined(record: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
}
