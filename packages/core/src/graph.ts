/**
 * Renderer-neutral graph vocabulary.
 *
 * This module deliberately contains no DOM, no rendering and no concept of any
 * product. Products map their own domain records at the boundary.
 */
export type GraphAttributes = Readonly<Record<string, unknown>>;

export interface GraphProvenance {
  /** Stable name of the producer, for example "muundo". */
  producer: string;
  /** Identifier of the snapshot or comparison that produced this graph. */
  snapshotId?: string;
  /** ISO-8601 timestamp at which the graph was captured. */
  capturedAt?: string;
  /** Human-readable source reference, such as a repository or corpus name. */
  source?: string;
  attributes?: GraphAttributes;
}

export interface GraphNode {
  id: string;
  /** Domain-defined, stable category such as "symbol" or "memory". */
  kind: string;
  label?: string;
  /**
   * Identifier of the parent node, one level coarser, in a {@link LeveledGraph}.
   * Absent on the coarsest level and in any plain {@link GraphModel}.
   */
  parentId?: string;
  attributes?: GraphAttributes;
  provenance?: GraphProvenance;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  /** Domain-defined relation such as "calls", "matches" or "recalls". */
  kind: string;
  label?: string;
  weight?: number;
  attributes?: GraphAttributes;
  provenance?: GraphProvenance;
}

export interface GraphModel {
  id: string;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  provenance?: GraphProvenance;
}

export interface GraphIndex {
  nodesById: ReadonlyMap<string, GraphNode>;
  edgesById: ReadonlyMap<string, GraphEdge>;
  incomingByNodeId: ReadonlyMap<string, readonly GraphEdge[]>;
  outgoingByNodeId: ReadonlyMap<string, readonly GraphEdge[]>;
}

export interface GraphValidationIssue {
  code: "duplicate-node-id" | "duplicate-edge-id" | "dangling-edge";
  message: string;
  elementId: string;
}

export function validateGraph(model: GraphModel): readonly GraphValidationIssue[] {
  const issues: GraphValidationIssue[] = [];
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();

  for (const node of model.nodes) {
    if (nodeIds.has(node.id)) {
      issues.push({ code: "duplicate-node-id", elementId: node.id, message: `Duplicate node id: ${node.id}` });
    }
    nodeIds.add(node.id);
  }

  for (const edge of model.edges) {
    if (edgeIds.has(edge.id)) {
      issues.push({ code: "duplicate-edge-id", elementId: edge.id, message: `Duplicate edge id: ${edge.id}` });
    }
    edgeIds.add(edge.id);
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      issues.push({ code: "dangling-edge", elementId: edge.id, message: `Edge ${edge.id} references a node outside the graph` });
    }
  }

  return issues;
}

export function createGraphIndex(model: GraphModel): GraphIndex {
  const nodesById = new Map(model.nodes.map((node) => [node.id, node]));
  const edgesById = new Map(model.edges.map((edge) => [edge.id, edge]));
  const incoming = new Map<string, GraphEdge[]>();
  const outgoing = new Map<string, GraphEdge[]>();

  for (const edge of model.edges) {
    const incomingEdges = incoming.get(edge.target) ?? [];
    incomingEdges.push(edge);
    incoming.set(edge.target, incomingEdges);
    const outgoingEdges = outgoing.get(edge.source) ?? [];
    outgoingEdges.push(edge);
    outgoing.set(edge.source, outgoingEdges);
  }

  return { nodesById, edgesById, incomingByNodeId: incoming, outgoingByNodeId: outgoing };
}


/**
 * One resolution of a {@link LeveledGraph}, for example a whole system seen as
 * a few groups, or one group seen as its members.
 */
export interface GraphLevel {
  /** Identifier, unique within the leveled graph. */
  id: string;
  /** Human-readable name of the level. */
  label: string;
  /** The graph of this level. Absent while the level is not loaded yet. */
  model?: GraphModel;
  /** Present when `model` holds only `shown` of the `total` nodes of the level. */
  partial?: { shown: number; total: number };
}

/**
 * A graph seen at several resolutions. `levels` run from the coarsest to the
 * finest; a node of a finer level points to its parent through
 * {@link GraphNode.parentId}.
 */
export interface LeveledGraph {
  id: string;
  provenance?: GraphProvenance;
  levels: readonly GraphLevel[];
}

export interface LeveledGraphValidationIssue {
  code: "missing-parent" | "parent-on-top-level" | "duplicate-level-id" | "inconsistent-partial";
  message: string;
  /** The offending node id, or the offending level id for level-wide issues. */
  elementId: string;
}

/**
 * Checks the level structure of a leveled graph. It does not re-run
 * {@link validateGraph} on each level model: call it separately for that.
 */
export function validateLeveledGraph(graph: LeveledGraph): readonly LeveledGraphValidationIssue[] {
  const issues: LeveledGraphValidationIssue[] = [];
  const levelIds = new Set<string>();

  graph.levels.forEach((level, position) => {
    if (levelIds.has(level.id)) {
      issues.push({ code: "duplicate-level-id", elementId: level.id, message: `Duplicate level id: ${level.id}` });
    }
    levelIds.add(level.id);

    if (level.partial && level.partial.shown > level.partial.total) {
      issues.push({
        code: "inconsistent-partial",
        elementId: level.id,
        message: `Level ${level.id} shows ${level.partial.shown} of only ${level.partial.total} nodes`,
      });
    }

    if (!level.model) return;

    if (position === 0) {
      for (const node of level.model.nodes) {
        if (node.parentId !== undefined) {
          issues.push({
            code: "parent-on-top-level",
            elementId: node.id,
            message: `Node ${node.id} has a parentId but sits on the coarsest level`,
          });
        }
      }
      return;
    }

    const above = graph.levels[position - 1]?.model;
    if (!above) return;
    const aboveIds = new Set(above.nodes.map((node) => node.id));
    for (const node of level.model.nodes) {
      if (node.parentId !== undefined && !aboveIds.has(node.parentId)) {
        issues.push({
          code: "missing-parent",
          elementId: node.id,
          message: `Node ${node.id} points to parent ${node.parentId}, absent from the level above`,
        });
      }
    }
  });

  return issues;
}
