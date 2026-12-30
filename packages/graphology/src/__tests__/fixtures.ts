import type { GraphEdge, GraphModel, GraphNode } from "elili-core";

export function node(id: string, extra: Partial<GraphNode> = {}): GraphNode {
  return { id, kind: "unit", ...extra };
}

export function edge(id: string, source: string, target: string, extra: Partial<GraphEdge> = {}): GraphEdge {
  return { id, source, target, kind: "calls", ...extra };
}

export function model(nodes: GraphNode[], edges: GraphEdge[] = []): GraphModel {
  return { id: "m", nodes, edges };
}

/** A ring of `count` nodes; `parentOf` gives each one its parent. */
export function ring(count: number, parentOf?: (index: number) => string): GraphModel {
  return model(
    Array.from({ length: count }, (_, i) => node(`n${i}`, { parentId: parentOf?.(i) })),
    Array.from({ length: count }, (_, i) => edge(`e${i}`, `n${i}`, `n${(i + 1) % count}`)),
  );
}
