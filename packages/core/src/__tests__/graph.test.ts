import {
  createGraphIndex,
  emptyGraphSelection,
  reduceGraphSelection,
  validateGraph,
  type GraphModel,
} from "../index";

const graph: GraphModel = {
  id: "test",
  nodes: [
    { id: "a", kind: "symbol", label: "A" },
    { id: "b", kind: "symbol", label: "B" },
  ],
  edges: [{ id: "a-calls-b", source: "a", target: "b", kind: "calls" }],
};

describe("shared graph contract", () => {
  it("indexes incoming and outgoing relations without a renderer", () => {
    const index = createGraphIndex(graph);
    expect(index.nodesById.get("a")?.label).toBe("A");
    expect(index.outgoingByNodeId.get("a")).toHaveLength(1);
    expect(index.incomingByNodeId.get("b")).toHaveLength(1);
  });

  it("reports duplicate ids and dangling relations", () => {
    const issues = validateGraph({
      ...graph,
      nodes: [...graph.nodes, { id: "a", kind: "duplicate" }],
      edges: [...graph.edges, { id: "missing", source: "a", target: "gone", kind: "calls" }],
    });
    expect(issues.map((issue) => issue.code)).toEqual(["duplicate-node-id", "dangling-edge"]);
  });

  it("keeps selection state independent of a renderer", () => {
    const selected = reduceGraphSelection(emptyGraphSelection(), { type: "replace", element: { type: "node", id: "a" } });
    const expanded = reduceGraphSelection(selected, { type: "toggle", element: { type: "edge", id: "a-calls-b" } });
    expect(expanded.selected).toHaveLength(2);
    expect(reduceGraphSelection(expanded, { type: "clear" })).toEqual({ selected: [] });
  });
});