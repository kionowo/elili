import type { GraphEdge, GraphModel, GraphNode, LeveledGraph } from "elili-core";
import { NodeRegistry, graphIssues, scopeKey, scopeModel } from "../levels.js";

const node = (id: string, parentId?: string): GraphNode => ({ id, kind: "item", ...(parentId ? { parentId } : {}) });
const edge = (source: string, target: string): GraphEdge => ({ id: `${source}-${target}`, source, target, kind: "calls" });
const model = (nodes: GraphNode[], edges: GraphEdge[] = []): GraphModel => ({ id: "m", nodes, edges });

const registry = (): NodeRegistry => {
  const result = new NodeRegistry();
  result.add(0, [node("p"), node("q")]);
  result.add(1, [node("a", "p"), node("b", "p"), node("c", "q"), node("d", "q")]);
  result.add(2, [node("f", "a")]);
  return result;
};

describe("scopeKey", () => {
  it("tells scopes apart", () => {
    const keys = [{ level: 0 }, { level: 1 }, { level: 1, parentId: "p" }, { level: 1, parentId: "q" }].map(scopeKey);
    expect(new Set(keys).size).toBe(4);
  });
});

describe("NodeRegistry", () => {
  it("remembers the level of every node", () => {
    expect(registry().get("a")).toEqual({ node: node("a", "p"), level: 1 });
    expect(registry().get("missing")).toBeUndefined();
    expect([...registry().values()]).toHaveLength(7);
  });

  it("gives the ancestors coarsest first", () => {
    expect(registry().path("f").map((known) => known.node.id)).toEqual(["p", "a", "f"]);
    expect(registry().path("missing")).toEqual([]);
  });

  it("stops at an unknown ancestor and on a parent cycle", () => {
    const result = new NodeRegistry();
    result.add(1, [node("orphan", "nowhere"), node("x", "y"), node("y", "x")]);
    expect(result.path("orphan").map((known) => known.node.id)).toEqual(["orphan"]);
    expect(result.path("x").map((known) => known.node.id)).toEqual(["y", "x"]);
  });

  it("goes one scope up", () => {
    expect(registry().parentScope({ level: 0 })).toBeUndefined();
    expect(registry().parentScope({ level: 2 })).toEqual({ level: 1 });
    expect(registry().parentScope({ level: 2, parentId: "a" })).toEqual({ level: 1, parentId: "p" });
    expect(registry().parentScope({ level: 1, parentId: "p" })).toEqual({ level: 0, parentId: undefined });
  });
});

describe("scopeModel", () => {
  const level = model(
    [node("a", "p"), node("b", "p"), node("c", "q"), node("d", "q")],
    [edge("a", "b"), edge("a", "c"), edge("d", "b"), edge("c", "d")],
  );

  it("returns the whole model without a parent", () => {
    expect(scopeModel(level, undefined, registry())).toBe(level);
  });

  it("folds outside neighbours into their parent as one border node", () => {
    const scoped = scopeModel(level, "p", registry());
    expect(scoped.nodes.map((item) => item.id)).toEqual(["a", "b", "q"]);
    expect(scoped.nodes[2]?.attributes).toEqual({ border: true });
    expect(scoped.edges.map((item) => [item.source, item.target])).toEqual([["a", "b"], ["a", "q"], ["q", "b"]]);
    expect(registry().get("q")?.node.attributes).toBeUndefined();
  });

  it("keeps the outside node itself when its parent is unknown", () => {
    const scoped = scopeModel(level, "p", new NodeRegistry());
    expect(scoped.nodes.map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
    expect(scoped.nodes.filter((item) => item.attributes?.border === true).map((item) => item.id)).toEqual(["c", "d"]);
  });
});

describe("graphIssues", () => {
  it("accepts a valid graph, loaded or not", () => {
    const graph: LeveledGraph = {
      id: "g",
      levels: [
        { id: "top", label: "Top", model: model([node("p")]) },
        { id: "low", label: "Low" },
      ],
    };
    expect(graphIssues(graph)).toEqual([]);
  });

  it("refuses a graph without levels", () => {
    expect(graphIssues({ id: "g", levels: [] })).toEqual(["The graph has no level."]);
  });

  it("reports level and model issues, the latter under their level", () => {
    const graph: LeveledGraph = {
      id: "g",
      levels: [
        { id: "top", label: "Top", model: model([node("p")]) },
        { id: "low", label: "Low", model: model([node("a", "ghost")], [edge("a", "nowhere")]) },
      ],
    };
    expect(graphIssues(graph)).toEqual([
      "Node a points to parent ghost, absent from the level above",
      "low: Edge a-nowhere references a node outside the graph",
    ]);
  });
});
