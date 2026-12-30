import { GraphValidationError, toGraphology } from "../adapter.js";
import { edge, model, node } from "./fixtures.js";

describe("toGraphology", () => {
  it("keeps node, edge and graph fields as attributes", () => {
    const provenance = { producer: "test" };
    const graph = toGraphology({
      ...model(
        [node("a", { label: "A", parentId: "p", attributes: { n: 1 }, provenance }), node("b")],
        [edge("e", "a", "b", { label: "E", weight: 3, provenance })],
      ),
      provenance,
    });

    expect(graph.type).toBe("directed");
    expect(graph.getAttributes()).toEqual({ id: "m", provenance });
    expect(graph.getNodeAttributes("a")).toEqual({
      kind: "unit", label: "A", parentId: "p", attributes: { n: 1 }, provenance,
    });
    expect(graph.getNodeAttributes("b")).toEqual({ kind: "unit" });
    expect(graph.getEdgeAttributes("e")).toEqual({ kind: "calls", label: "E", weight: 3, provenance });
    expect([graph.source("e"), graph.target("e")]).toEqual(["a", "b"]);
  });

  it("merges edges of the same direction, adding weights and keeping each one whole", () => {
    const edges = [
      edge("e1", "a", "b", { weight: 2, label: "first", attributes: { x: 1 }, provenance: { producer: "one" } }),
      edge("e2", "a", "b"),
      edge("e3", "a", "b", { weight: 5, kind: "imports", label: "third", attributes: { y: 2 } }),
      edge("back", "b", "a"),
    ];
    const graph = toGraphology(model([node("a"), node("b")], edges));

    expect(graph.edges().sort()).toEqual(["back", "e1"]);
    const merged = graph.getEdgeAttributes("e1");
    expect(Object.keys(merged).sort()).toEqual(["merged", "weight"]);
    expect(merged.weight).toBe(8);
    expect(merged.merged).toHaveLength(3);
    (merged.merged as unknown[]).forEach((original, i) => expect(original).toBe(edges[i]));
    expect([graph.source("e1"), graph.target("e1")]).toEqual(["a", "b"]);
    expect(graph.getEdgeAttributes("back")).toEqual({ kind: "calls" });
  });

  it("keeps the kind of merged edges only when they all share it", () => {
    const edges = [edge("e1", "a", "a"), edge("e2", "a", "a")];
    const graph = toGraphology(model([node("a")], edges));
    expect(graph.getEdgeAttributes("e1")).toEqual({ kind: "calls", weight: 2, merged: edges });
  });

  it("lets neither of two parallel edges' provenance speak for the other", () => {
    const edges = [
      edge("e1", "a", "b", { provenance: { producer: "one", snapshotId: "s1" } }),
      edge("e2", "a", "b", { provenance: { producer: "two", source: "repo" } }),
    ];
    const attributes = toGraphology(model([node("a"), node("b")], edges)).getEdgeAttributes("e1");

    expect(attributes).not.toHaveProperty("provenance");
    expect(attributes.merged).toEqual([
      expect.objectContaining({ id: "e1", provenance: { producer: "one", snapshotId: "s1" } }),
      expect.objectContaining({ id: "e2", provenance: { producer: "two", source: "repo" } }),
    ]);
  });

  it("gives a lone edge no merged list", () => {
    const graph = toGraphology(model([node("a"), node("b")], [edge("e", "a", "b", { attributes: { x: 1 } })]));
    expect(graph.getEdgeAttributes("e")).toEqual({ kind: "calls", attributes: { x: 1 } });
    expect(graph.getEdgeAttributes("e")).not.toHaveProperty("merged");
  });

  it.each([
    ["source", edge("bad", "ghost", "a")],
    ["target", edge("bad", "a", "ghost")],
  ])("refuses an edge with a missing %s", (_end, dangling) => {
    const convert = () => toGraphology(model([node("a")], [dangling]));
    expect(convert).toThrow(GraphValidationError);
    try {
      convert();
    } catch (error) {
      expect((error as GraphValidationError).issues).toEqual([
        expect.objectContaining({ code: "dangling-edge", elementId: "bad" }),
      ]);
    }
  });

  it("refuses duplicate ids", () => {
    expect(() => toGraphology(model([node("a"), node("a")]))).toThrow(GraphValidationError);
  });

  it("accepts an empty model", () => {
    const graph = toGraphology(model([]));
    expect([graph.order, graph.size]).toEqual([0, 0]);
  });
});
