import {
  createGraphIndex,
  validateGraph,
  validateLeveledGraph,
  type EvidenceProvider,
  type GraphModel,
  type LeveledGraph,
} from "../index";

/** A 0.1 model exactly as 0.1.0 consumers wrote it: no parentId anywhere. */
const legacyModel: GraphModel = {
  id: "legacy",
  nodes: [
    { id: "a", kind: "symbol", label: "A" },
    { id: "b", kind: "symbol", label: "B", attributes: { weight: 2 } },
  ],
  edges: [{ id: "a-calls-b", source: "a", target: "b", kind: "calls", weight: 1 }],
  provenance: { producer: "muundo", snapshotId: "s1" },
};

const model = (id: string, nodes: GraphModel["nodes"]): GraphModel => ({ id, nodes, edges: [] });

const valid = (): LeveledGraph => ({
  id: "g",
  levels: [
    { id: "coarse", label: "Coarse", model: model("coarse", [{ id: "p1", kind: "group" }]) },
    {
      id: "fine",
      label: "Fine",
      model: model("fine", [
        { id: "c1", kind: "item", parentId: "p1" },
        { id: "c2", kind: "item", parentId: "p1" },
      ]),
    },
  ],
});

const codes = (graph: LeveledGraph): string[] => validateLeveledGraph(graph).map((issue) => issue.code);

describe("0.1 compatibility", () => {
  it("keeps an existing GraphModel valid and indexable without parentId", () => {
    expect(validateGraph(legacyModel)).toEqual([]);
    expect(createGraphIndex(legacyModel).outgoingByNodeId.get("a")).toHaveLength(1);
  });

  it("accepts a 0.1 model as the only level of a leveled graph", () => {
    const graph: LeveledGraph = { id: "g", levels: [{ id: "only", label: "Only", model: legacyModel }] };
    expect(validateLeveledGraph(graph)).toEqual([]);
  });

  it("does not make validateGraph look at parentId", () => {
    const orphan = model("m", [{ id: "x", kind: "k", parentId: "nowhere" }]);
    expect(validateGraph(orphan)).toEqual([]);
  });
});

describe("validateLeveledGraph", () => {
  it("accepts a consistent leveled graph", () => {
    expect(validateLeveledGraph(valid())).toEqual([]);
  });

  describe("missing-parent", () => {
    it("flags a parentId absent from the level above", () => {
      const graph = valid();
      graph.levels = [
        graph.levels[0]!,
        { id: "fine", label: "Fine", model: model("fine", [{ id: "c1", kind: "item", parentId: "ghost" }]) },
      ];
      const issues = validateLeveledGraph(graph);
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ code: "missing-parent", elementId: "c1" });
    });

    it("does not check when the level above is not loaded", () => {
      const graph: LeveledGraph = {
        id: "g",
        levels: [
          { id: "coarse", label: "Coarse" },
          { id: "fine", label: "Fine", model: model("fine", [{ id: "c1", kind: "item", parentId: "anything" }]) },
        ],
      };
      expect(codes(graph)).toEqual([]);
    });

    it("does not check a level that is not loaded", () => {
      const graph = valid();
      graph.levels = [graph.levels[0]!, { id: "fine", label: "Fine" }];
      expect(codes(graph)).toEqual([]);
    });
  });

  describe("parent-on-top-level", () => {
    it("flags a parentId on the coarsest level", () => {
      const graph: LeveledGraph = {
        id: "g",
        levels: [{ id: "coarse", label: "Coarse", model: model("coarse", [{ id: "p1", kind: "group", parentId: "x" }]) }],
      };
      const issues = validateLeveledGraph(graph);
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ code: "parent-on-top-level", elementId: "p1" });
    });

    it("does not flag a top-level node without parentId", () => {
      expect(codes(valid())).not.toContain("parent-on-top-level");
    });
  });

  describe("duplicate-level-id", () => {
    it("flags two levels with the same id", () => {
      const graph = valid();
      graph.levels = [...graph.levels, { id: "fine", label: "Again" }];
      const issues = validateLeveledGraph(graph);
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ code: "duplicate-level-id", elementId: "fine" });
    });

    it("does not flag distinct level ids", () => {
      expect(codes(valid())).not.toContain("duplicate-level-id");
    });
  });

  describe("inconsistent-partial", () => {
    it("flags shown greater than total", () => {
      const graph = valid();
      graph.levels = [graph.levels[0]!, { ...graph.levels[1]!, partial: { shown: 11, total: 10 } }];
      const issues = validateLeveledGraph(graph);
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({ code: "inconsistent-partial", elementId: "fine" });
    });

    it("accepts shown equal to or below total", () => {
      const graph = valid();
      graph.levels = [
        { ...graph.levels[0]!, partial: { shown: 5, total: 5 } },
        { ...graph.levels[1]!, partial: { shown: 2, total: 10 } },
      ];
      expect(codes(graph)).toEqual([]);
    });
  });
});

describe("EvidenceProvider", () => {
  it("can be implemented by a product without any domain concept in the contract", async () => {
    const provider: EvidenceProvider = {
      loadLevel: async (levelId, parentId) => model(`${levelId}:${parentId ?? "all"}`, []),
      describe: async (ref) => [{ title: "Origin", rows: [{ label: "id", value: ref.id, href: "https://example.test" }] }],
    };
    expect((await provider.loadLevel("fine", "p1")).id).toBe("fine:p1");
    const sections = await provider.describe({ type: "node", id: "c1" });
    expect(sections[0]?.rows[0]).toEqual({ label: "id", value: "c1", href: "https://example.test" });
  });
});
