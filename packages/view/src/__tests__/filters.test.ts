import type { GraphModel } from "elili-core";
import { filterChoices, nodeHidden, resolutionOf, type Filters } from "../filters.js";

const model: GraphModel = {
  id: "m",
  nodes: [
    { id: "a", kind: "function" },
    { id: "b", kind: "file", attributes: { test: true } },
    { id: "c", kind: "function" },
  ],
  edges: [
    { id: "1", source: "a", target: "c", kind: "calls", attributes: { resolution: "resolved" } },
    { id: "2", source: "c", target: "a", kind: "calls", attributes: { resolution: "guessed" } },
    { id: "3", source: "a", target: "b", kind: "calls" },
  ],
};

const none: Filters = { hiddenKinds: new Set(), hiddenResolutions: new Set(), hideTests: false };

describe("filters", () => {
  it("offers the sorted distinct values of the view", () => {
    expect(filterChoices(model)).toEqual({ kinds: ["file", "function"], resolutions: ["guessed", "resolved"], hasTests: true });
    expect(filterChoices({ id: "e", nodes: [], edges: [] })).toEqual({ kinds: [], resolutions: [], hasTests: false });
  });

  it("reads a resolution only when it is a string", () => {
    expect(resolutionOf({ resolution: "resolved" })).toBe("resolved");
    expect(resolutionOf({ resolution: 1 })).toBeUndefined();
    expect(resolutionOf(undefined)).toBeUndefined();
  });

  it("hides by kind and by test flag", () => {
    expect(nodeHidden("file", { test: true }, none)).toBe(false);
    expect(nodeHidden("file", { test: true }, { ...none, hideTests: true })).toBe(true);
    expect(nodeHidden("file", { test: "true" }, { ...none, hideTests: true })).toBe(false);
    expect(nodeHidden("file", undefined, { ...none, hiddenKinds: new Set(["file"]) })).toBe(true);
  });
});
