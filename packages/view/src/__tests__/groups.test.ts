import type { GraphEdge, GraphModel, GraphNode } from "elili-core";
import { GROUP_KIND, folderOf, folderOfBubble, folderTrail, folderView, hasFolders, isGroupLink } from "../groups.js";

const node = (id: string, group?: unknown): GraphNode => ({
  id,
  kind: "item",
  ...(group === undefined ? {} : { attributes: { group } as GraphNode["attributes"] }),
});
const edge = (source: string, target: string, weight?: number): GraphEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  kind: "calls",
  ...(weight === undefined ? {} : { weight }),
});
const model = (nodes: GraphNode[], edges: GraphEdge[] = []): GraphModel => ({ id: "m", nodes, edges });

const ids = (nodes: readonly GraphNode[]): string[] => nodes.map((each) => each.id);

// root: r, s; src/: m; src/app/: a, b; src/lib/: l; docs/deep/er/: d, e
const tree = model(
  [
    node("r"),
    node("s", "."),
    node("m", "src"),
    node("a", "src/app"),
    node("b", "src/app"),
    node("l", "src/lib"),
    node("d", "docs/deep/er"),
    node("e", "docs/deep/er"),
  ],
  [
    edge("r", "s", 7),
    edge("r", "a", 2),
    edge("r", "b"),
    edge("l", "r"),
    edge("a", "l"),
    edge("b", "l", 3),
    edge("l", "a"),
    edge("a", "b"),
    edge("m", "a"),
    edge("d", "r"),
  ],
);

describe("folderOf", () => {
  it("reads the group, with the root as the empty string", () => {
    expect(folderOf(node("x", "src/app"))).toBe("src/app");
    expect(folderOf(node("x", "."))).toBe("");
    expect(folderOf(node("x", ""))).toBe("");
    expect(folderOf(node("x"))).toBe("");
    expect(folderOf(node("x", 3))).toBe("");
  });
});

describe("hasFolders", () => {
  it("is true only when a node is below the root", () => {
    expect(hasFolders(tree)).toBe(true);
    expect(hasFolders(model([node("a"), node("b", ".")]))).toBe(false);
    expect(hasFolders(model([]))).toBe(false);
  });
});

describe("folderView at the root", () => {
  const view = folderView(tree);

  it("shows the root's own nodes and one bubble per subfolder", () => {
    expect(ids(view.model.nodes)).toEqual(["r", "s", "group:src", "group:docs/deep/er"]);
    expect(view.model.id).toBe("m");
  });

  it("describes a bubble, naming a single child chain after its deepest folder", () => {
    expect(view.model.nodes[3]).toEqual({
      id: "group:docs/deep/er",
      kind: GROUP_KIND,
      label: "docs/deep/er (2)",
      attributes: { members: 2, group: "docs/deep/er" },
    });
  });

  it("lists every node beneath a bubble, most linked first", () => {
    expect([...view.members.keys()]).toEqual(["group:src", "group:docs/deep/er"]);
    expect(ids(view.members.get("group:src")!)).toEqual(["a", "l", "b", "m"]);
    expect(ids(view.members.get("group:docs/deep/er")!)).toEqual(["d", "e"]);
  });

  it("keeps direct links as they are and adds up the others per direction", () => {
    const [direct, ...aggregated] = view.model.edges;
    expect(direct).toBe(tree.edges[0]);
    expect(aggregated).toEqual([
      { id: "group-link:r>group:src", source: "r", target: "group:src", kind: "links", weight: 3 },
      { id: "group-link:group:src>r", source: "group:src", target: "r", kind: "links", weight: 1 },
      { id: "group-link:group:docs/deep/er>r", source: "group:docs/deep/er", target: "r", kind: "links", weight: 1 },
    ]);
  });

  it("marks only the aggregated links as group links", () => {
    expect(view.model.edges.map((each) => isGroupLink(each.id))).toEqual([false, true, true, true]);
  });
});

describe("folderView inside a folder", () => {
  const view = folderView(tree, "src");

  /** The nodes and edges of a view without its outside folders. */
  const inner = (shown: typeof view) => {
    const out = new Set(shown.model.nodes.filter((each) => each.attributes?.border).map((each) => each.id));
    return {
      nodes: shown.model.nodes.filter((each) => !out.has(each.id)),
      edges: shown.model.edges.filter((each) => !out.has(each.source) && !out.has(each.target)),
    };
  };

  it("shows the folder's own nodes and its subfolders", () => {
    expect(ids(inner(view).nodes)).toEqual(["m", "group:src/app", "group:src/lib"]);
    expect(ids(view.members.get("group:src/app")!)).toEqual(["a", "b"]);
  });

  it("links bubbles to each other", () => {
    expect(inner(view).edges).toEqual([
      { id: "group-link:group:src/app>group:src/lib", source: "group:src/app", target: "group:src/lib", kind: "links", weight: 4 },
      { id: "group-link:group:src/lib>group:src/app", source: "group:src/lib", target: "group:src/app", kind: "links", weight: 1 },
      { id: "group-link:m>group:src/app", source: "m", target: "group:src/app", kind: "links", weight: 1 },
    ]);
  });

  it("folds what it is linked with outside into grey bubbles, without links between them", () => {
    const border = view.model.nodes.filter((each) => each.attributes?.border);
    expect(border.length).toBeGreaterThan(0);
    const out = new Set(ids(border));
    expect(view.model.edges.filter((each) => out.has(each.source) && out.has(each.target))).toEqual([]);
    expect(view.model.edges.some((each) => out.has(each.source) || out.has(each.target))).toBe(true);
    for (const each of border) expect(each.label).toMatch(/^↗ .+ \(\d+\)$/);
  });

  it("shows a leaf folder with its links unchanged", () => {
    const leaf = folderView(tree, "src/app");
    expect(ids(inner(leaf).nodes)).toEqual(["a", "b"]);
    expect(inner(leaf).edges).toEqual([edge("a", "b")]);
  });

  it("does not take a sibling sharing a name prefix for a subfolder", () => {
    const siblings = model([node("a", "src"), node("b", "src-old"), node("c", "src/x")]);
    expect(ids(folderView(siblings, "src").model.nodes)).toEqual(["a", "group:src/x"]);
  });

  it("stops compressing a chain at a folder with its own nodes", () => {
    const chain = model([node("a", "x/y"), node("b", "x/y/z")]);
    expect(ids(folderView(chain).model.nodes)).toEqual(["group:x/y"]);
  });
});

describe("FolderView.links", () => {
  const originalsOf = (view: ReturnType<typeof folderView>) =>
    Object.fromEntries([...view.links].map(([id, list]) => [id, list.map((each) => each.id)]));

  it.each(["", "src"])("has an entry for each aggregated link of %j, matching its weight", (folder) => {
    const view = folderView(tree, folder);
    const aggregated = view.model.edges.filter((each) => isGroupLink(each.id));
    expect([...view.links.keys()].sort()).toEqual(aggregated.map((each) => each.id).sort());
    for (const link of aggregated) {
      const originals = view.links.get(link.id)!;
      expect(originals.reduce((sum, each) => sum + (each.weight ?? 1), 0)).toBe(link.weight);
      for (const each of originals) expect(tree.edges.find((other) => other.id === each.id)).toBe(each);
    }
  });

  it("holds every original edge, none lost", () => {
    expect(originalsOf(folderView(tree))).toEqual({
      "group-link:r>group:src": ["r-a", "r-b"],
      "group-link:group:src>r": ["l-r"],
      "group-link:group:docs/deep/er>r": ["d-r"],
    });
  });

  it("covers the links between bubbles and with outside folders", () => {
    const view = folderView(tree, "src");
    expect([...view.links.values()].flat().map((each) => each.id).sort()).toEqual(
      ["a-l", "b-l", "l-a", "l-r", "m-a", "r-a", "r-b"],
    );
  });

  it("keeps parallel edges apart", () => {
    const first = { ...edge("u", "v"), id: "one", provenance: { producer: "one" } };
    const second = { ...edge("u", "v"), id: "two", kind: "imports" };
    const view = folderView(model([node("u"), node("v", "x")], [first, second]));
    const originals = view.links.get("group-link:u>group:x")!;
    expect(originals).toHaveLength(2);
    expect(originals[0]).toBe(first);
    expect(originals[1]).toBe(second);
  });

  it("is empty when no link is aggregated", () => {
    expect(folderView(tree, "src/app").links.has("a-b")).toBe(false);
    expect(folderView(model([node("a"), node("b")], [edge("a", "b")])).links.size).toBe(0);
  });
});

describe("folderOfBubble", () => {
  it("gives the folder back", () => {
    expect(folderOfBubble("group:src/app")).toBe("src/app");
  });
});

describe("folderTrail", () => {
  it("is empty at the root", () => {
    expect(folderTrail(tree, "")).toEqual([]);
  });

  it("goes through each folder shown on the way", () => {
    expect(folderTrail(tree, "src/app")).toEqual(["src", "src/app"]);
  });

  it("skips the folders a compressed chain skips", () => {
    expect(folderTrail(tree, "docs/deep/er")).toEqual(["docs/deep/er"]);
  });

  it("ends at the asked folder when no bubble leads to it", () => {
    expect(folderTrail(tree, "docs/deep")).toEqual(["docs/deep"]);
    expect(folderTrail(tree, "src/none")).toEqual(["src", "src/none"]);
  });
});

describe("folderTrail past outside folders", () => {
  it("never goes through a folder that is only linked", () => {
    const nested = model([node("u", "a"), node("d", "a/b/c"), node("e", "a/b")], [edge("d", "u"), edge("e", "u")]);
    expect(folderTrail(nested, "a/b/c").at(-1)).toBe("a/b/c");
  });
});
