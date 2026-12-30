import type { GraphAttributes, LeveledGraph } from "elili-core";
import { notices, summary } from "../notices.js";

const graph = (attributes?: GraphAttributes, partial?: { shown: number; total: number }): LeveledGraph => ({
  id: "g",
  ...(attributes ? { provenance: { producer: "test", attributes } } : {}),
  levels: [{ id: "l", label: "Files", ...(partial ? { partial } : {}) }],
});

describe("notices", () => {
  it("says nothing when nothing is known to be missing", () => {
    expect(notices(graph())).toEqual([]);
    expect(notices(graph({ complete: true, skippedFileCount: 0, callCoverage: { unresolved: 0 } }, { shown: 5, total: 5 }))).toEqual([]);
  });

  it("counts what a partial level leaves out", () => {
    expect(notices(graph(undefined, { shown: 3, total: 10 }))).toEqual(["Files: 3 of 10 shown, 7 left out."]);
  });

  it("reports an incomplete analysis in figures", () => {
    expect(notices(graph({ complete: false, skippedFileCount: 2, partialAnalysisCount: 1 }))).toEqual([
      "The analysis is incomplete.",
      "2 file(s) skipped.",
      "1 partial analysis stage(s).",
    ]);
  });

  it("lists only the calls that are not drawn", () => {
    const callCoverage = { unresolved: 4, undetermined: 0, outside: 2, excludedByEntityCap: 1, excludedByEdgeCap: 3, resolved: 9 };
    expect(notices(graph({ callCoverage }))).toEqual([
      "Calls not drawn: 4 unresolved, 2 outside the analysed code, 1 cut by the entity limit, 3 cut by the edge limit.",
    ]);
  });

  it("ignores figures of the wrong shape", () => {
    expect(notices(graph({ skippedFileCount: "2", callCoverage: null }))).toEqual([]);
  });
});

describe("summary", () => {
  it("is empty when nothing is missing", () => {
    expect(summary({ id: "g", levels: [] })).toBe("");
  });

  it("counts what is missing in one line", () => {
    const attributes = { complete: false, skippedFileCount: 7, callCoverage: { unresolved: 252, outside: 83840 } };
    const graph = {
      id: "g",
      provenance: { producer: "p", attributes },
      levels: [{ id: "l", label: "L", partial: { shown: 5, total: 9 } }],
    };
    expect(summary(graph)).toBe("Partial view: 7 files skipped · 84k calls not drawn · 4 nodes left out");
  });

  it("still says the view is partial without a figure", () => {
    expect(summary({ id: "g", provenance: { producer: "p", attributes: { complete: false } }, levels: [] })).toBe("Partial view");
  });
});
