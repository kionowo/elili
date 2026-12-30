import { score, search } from "../search.js";

const item = (id: string, label?: string) => ({ node: { id, kind: "item", ...(label ? { label } : {}) } });

describe("score", () => {
  it("ignores case and requires the characters in order", () => {
    expect(score("LOAD", "loadLevel")).toBeDefined();
    expect(score("lvl", "loadLevel")).toBeDefined();
    expect(score("daol", "load")).toBeUndefined();
    expect(score("", "load")).toBeUndefined();
  });

  it("ranks exact, then shorter substring, then scattered", () => {
    const [exact, short, long, scattered] = ["load", "loader", "loadEverything", "lo_a_d"].map((text) => score("load", text)!);
    expect(exact).toBeGreaterThan(short!);
    expect(short).toBeGreaterThan(long!);
    expect(long).toBeGreaterThan(scattered!);
  });
});

describe("search", () => {
  it("matches on label or id, the label counting for more", () => {
    const found = search("parse", [item("parse", "other"), item("x", "parse"), item("y", "nothing")]);
    expect(found.map((entry) => entry.node.id)).toEqual(["x", "parse"]);
  });

  it("limits the results and returns none for an empty query", () => {
    const many = Array.from({ length: 30 }, (_, index) => item(`n${index}`));
    expect(search("n", many)).toHaveLength(20);
    expect(search("n", many, 3)).toHaveLength(3);
    expect(search("", many)).toEqual([]);
  });
});
