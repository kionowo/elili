import { fallbackSections, provenanceSections, safeHref } from "../evidence-panel.js";

describe("safeHref", () => {
  it.each(["http://example.test", "https://example.test", "file:///tmp/a.ts", "vscode://file/tmp/a.ts:3", "VSCode://file/a"])(
    "opens %s",
    (href) => expect(safeHref(href)).toBe(href),
  );

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "vscode://command/workbench.action.terminal.new",
    "vscode://publisher.extension/run",
    "vscode://files/tmp/a.ts",
    "vscode://file",
    "vscode:file/tmp/a.ts",
    "vscode-insiders://file/tmp/a.ts",
    "//example.test",
    "relative/path",
    "",
  ])("refuses %j", (href) => expect(safeHref(href)).toBeUndefined());

  it("accepts no link", () => expect(safeHref(undefined)).toBeUndefined());
});

describe("fallbackSections", () => {
  it("describes a node with its attributes", () => {
    expect(fallbackSections({ id: "a", kind: "function", label: "A", attributes: { file: "a.ts", lines: 3 } })).toEqual([
      {
        title: "A",
        rows: [
          { label: "id", value: "a" },
          { label: "kind", value: "function" },
          { label: "file", value: "a.ts" },
          { label: "lines", value: "3" },
        ],
      },
    ]);
  });

  it("describes an edge with its ends and weight", () => {
    const [section] = fallbackSections({ id: "e", source: "a", target: "b", kind: "calls", weight: 0 });
    expect(section?.title).toBe("e");
    expect(section?.rows.map((row) => row.value)).toEqual(["e", "calls", "a", "b", "0"]);
  });
});

describe("provenanceSections", () => {
  const ofGraph = { producer: "graph-producer", snapshotId: "g1", attributes: { files: 12 } };

  it("prefers the element's own over the graph's", () => {
    const own = {
      producer: "muundo",
      snapshotId: "s1",
      capturedAt: "2000-01-01T00:00:00Z",
      source: "repo",
      attributes: { tool: "x", depth: 2 },
    };
    expect(provenanceSections(own, ofGraph)).toEqual([
      {
        title: "Provenance (declared, not verified)",
        rows: [
          { label: "producer", value: "muundo" },
          { label: "snapshotId", value: "s1" },
          { label: "capturedAt", value: "2000-01-01T00:00:00Z" },
          { label: "source", value: "repo" },
          { label: "tool", value: "x" },
          { label: "depth", value: "2" },
        ],
      },
    ]);
  });

  it("does not complete the element's own with the graph's", () => {
    expect(provenanceSections({ producer: "p" }, ofGraph)[0]?.rows).toEqual([{ label: "producer", value: "p" }]);
  });

  it("falls back to the graph's, without the graph's attributes", () => {
    expect(provenanceSections(undefined, ofGraph)).toEqual([
      {
        title: "Provenance of the graph (declared, not verified)",
        rows: [
          { label: "producer", value: "graph-producer" },
          { label: "snapshotId", value: "g1" },
        ],
      },
    ]);
  });

  it("says nothing without a provenance", () => {
    expect(provenanceSections(undefined, undefined)).toEqual([]);
  });
});
