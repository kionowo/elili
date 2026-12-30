import { validateGraph, validateLeveledGraph, type GraphEdge, type GraphModel, type GraphNode, type LeveledGraph } from "elili-core";

/** What is on screen: one level, possibly restricted to the children of a node. */
export interface Scope {
  level: number;
  parentId?: string;
  /** The folder opened, when the scope is browsed by folder. */
  opened?: string;
}

export interface KnownNode {
  node: GraphNode;
  level: number;
}

export function scopeKey({ level, parentId }: Scope): string {
  return `${level}\u0000${parentId ?? ""}`;
}

/** Every node seen so far, so that ancestors and search work across levels. */
export class NodeRegistry {
  private readonly nodes = new Map<string, KnownNode>();

  add(level: number, nodes: readonly GraphNode[]): void {
    for (const node of nodes) this.nodes.set(node.id, { node, level });
  }

  get(id: string): KnownNode | undefined {
    return this.nodes.get(id);
  }

  values(): IterableIterator<KnownNode> {
    return this.nodes.values();
  }

  /** The ancestors of a node, coarsest first, the node itself last. */
  path(id: string): KnownNode[] {
    const path: KnownNode[] = [];
    const seen = new Set<string>();
    for (let next: string | undefined = id; next !== undefined && !seen.has(next); ) {
      seen.add(next);
      const known = this.nodes.get(next);
      if (!known) break;
      path.unshift(known);
      next = known.node.parentId;
    }
    return path;
  }

  /** The scope one step up, or undefined on the coarsest level. */
  parentScope(scope: Scope): Scope | undefined {
    if (scope.level === 0) return undefined;
    if (scope.parentId === undefined) return { level: scope.level - 1 };
    return { level: scope.level - 1, parentId: this.nodes.get(scope.parentId)?.node.parentId };
  }
}

/**
 * Restricts a level to the children of `parentId`. Outside neighbours stay as
 * border nodes (`attributes.border`), folded into their parent when it is
 * known, so that the view keeps what the children are connected to.
 */
export function scopeModel(model: GraphModel, parentId: string | undefined, registry: NodeRegistry): GraphModel {
  if (parentId === undefined) return model;

  const inside = new Set(model.nodes.filter((node) => node.parentId === parentId).map((node) => node.id));
  const byId = new Map(model.nodes.map((node) => [node.id, node]));
  const nodes: GraphNode[] = model.nodes.filter((node) => inside.has(node.id));
  const border = new Map<string, GraphNode>();

  const standIn = (id: string): string => {
    const outside = byId.get(id);
    const folded = outside?.parentId === undefined ? undefined : registry.get(outside.parentId)?.node;
    const node = folded && folded.id !== parentId ? folded : outside;
    if (!node) return id;
    if (!border.has(node.id)) border.set(node.id, { ...node, attributes: { ...node.attributes, border: true } });
    return node.id;
  };

  const edges: GraphEdge[] = [];
  for (const edge of model.edges) {
    const source = inside.has(edge.source);
    const target = inside.has(edge.target);
    if (source && target) edges.push(edge);
    else if (source) edges.push({ ...edge, target: standIn(edge.target) });
    else if (target) edges.push({ ...edge, source: standIn(edge.source) });
  }

  return { ...model, nodes: [...nodes, ...border.values()], edges };
}

/** Everything that stops a leveled graph from being drawn. */
export function graphIssues(graph: LeveledGraph): string[] {
  return [
    ...(graph.levels.length === 0 ? ["The graph has no level."] : []),
    ...validateLeveledGraph(graph).map((issue) => issue.message),
    ...graph.levels.flatMap((level) => (level.model ? validateGraph(level.model).map((issue) => `${level.id}: ${issue.message}`) : [])),
  ];
}
