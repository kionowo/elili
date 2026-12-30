import { toGraphology } from "../adapter.js";
import { defaultIterations, layoutLevel, type Positions } from "../layout.js";
import { model, node, ring } from "./fixtures.js";

/** Far apart compared with the spread of the children (2 % of the diagonal). */
const anchors: Positions = { left: { x: -500, y: -200 }, right: { x: 700, y: 300 } };
const spread = 0.02 * Math.hypot(1200, 500);
const parentOf = (i: number) => (i < 10 ? "left" : "right");
const children = () => toGraphology(ring(20, parentOf));

/** Mean of (child - parent) over the anchored nodes. */
function meanOffset(positions: Positions) {
  let [x, y] = [0, 0];
  for (let i = 0; i < 20; i += 1) {
    x += (positions[`n${i}`].x - anchors[parentOf(i)].x) / 20;
    y += (positions[`n${i}`].y - anchors[parentOf(i)].y) / 20;
  }
  return { x, y };
}

describe("layoutLevel", () => {
  it.each([0, 50])("is deterministic at %i iterations", async (iterations) => {
    const first = await layoutLevel(children(), { anchors, iterations });
    const second = await layoutLevel(children(), { anchors, iterations });
    expect(second).toEqual(first);
    expect(Object.keys(first)).toHaveLength(20);
    for (const { x, y } of Object.values(first)) expect([x, y].every(Number.isFinite)).toBe(true);
  });

  it("does not use Math.random", async () => {
    const random = jest.spyOn(Math, "random");
    await layoutLevel(children(), { anchors, iterations: 10 });
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });

  it("leaves the graph untouched", async () => {
    const graph = children();
    const before = graph.export();
    await layoutLevel(graph, { anchors, iterations: 10 });
    expect(graph.export()).toEqual(before);
  });

  it("starts each child next to its parent", async () => {
    const positions = await layoutLevel(children(), { anchors, iterations: 0 });
    for (let i = 0; i < 20; i += 1) {
      const { x, y } = positions[`n${i}`];
      const parent = anchors[parentOf(i)];
      // The spread, plus at most as much again from the re-centring translation.
      expect(Math.hypot(x - parent.x, y - parent.y)).toBeLessThanOrEqual(2 * spread);
    }
  });

  it.each([0, 100])("keeps the level centred on its anchors after %i iterations", async (iterations) => {
    const { x, y } = meanOffset(await layoutLevel(children(), { anchors, iterations }));
    expect(x).toBeCloseTo(0, 2);
    expect(y).toBeCloseTo(0, 2);
  });

  it("uses a fixed spread around a single anchor", async () => {
    const graph = toGraphology(ring(5, () => "p"));
    const positions = await layoutLevel(graph, { anchors: { p: { x: 100, y: 100 } }, iterations: 0 });
    for (const { x, y } of Object.values(positions)) {
      expect(Math.hypot(x - 100, y - 100)).toBeLessThanOrEqual(20);
    }
  });

  it("ignores a parent that has no anchor", async () => {
    const graph = toGraphology(model([node("a", { parentId: "constructor" })]));
    expect(await layoutLevel(graph, { anchors, iterations: 0 })).toEqual(
      await layoutLevel(graph, { iterations: 0 }),
    );
  });

  it("returns no position for an empty graph", async () => {
    await expect(layoutLevel(toGraphology(model([])))).resolves.toEqual({});
  });

  it.each([-1, 1.5, NaN, Infinity])("refuses %p iterations", async (iterations) => {
    await expect(layoutLevel(children(), { iterations })).rejects.toThrow(RangeError);
  });

  it("rejects with the reason of an already aborted signal", async () => {
    const reason = new Error("left the level");
    await expect(layoutLevel(children(), { signal: AbortSignal.abort(reason) })).rejects.toBe(reason);
  });

  it("stops a running layout when the signal aborts", async () => {
    const controller = new AbortController();
    const reason = new Error("descended");
    // Far more work than the test timeout allows: only the abort can end it.
    const running = layoutLevel(toGraphology(ring(300)), { iterations: 10_000_000, signal: controller.signal });
    setTimeout(() => controller.abort(reason), 50);
    await expect(running).rejects.toBe(reason);
  });
});

describe("defaultIterations", () => {
  it.each([[0, 500], [500, 500], [501, 200], [5000, 200], [5001, 100], [20000, 100], [20001, 60]])("%i nodes: %i", (order, expected) => {
    expect(defaultIterations(order)).toBe(expected);
  });
});

describe("progress", () => {
  it("ends on the number of iterations asked for", async () => {
    const graph = toGraphology({
      id: "g",
      nodes: [{ id: "a", kind: "n" }, { id: "b", kind: "n" }],
      edges: [{ id: "e", source: "a", target: "b", kind: "l" }],
    });
    const seen: [number, number][] = [];
    await layoutLevel(graph, { iterations: 3, onProgress: (done, total) => seen.push([done, total]) });
    expect(seen.at(-1)).toEqual([3, 3]);
  });
});
