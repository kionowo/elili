/** Deterministic synthetic graph: clustered, like code units calling each other. */
export function generate(nodeCount = 3000, edgeCount = 13000, clusters = 30) {
  let state = 42;
  const random = (bound) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * bound);
  };
  const nodes = Array.from({ length: nodeCount }, (_, i) => ({ id: `n${i}`, kind: "file" }));
  const edges = [];
  const seen = new Set();
  while (edges.length < edgeCount) {
    const source = random(nodeCount);
    // Four edges in five stay inside the source's cluster.
    const target =
      random(5) < 4 ? (source % clusters) + clusters * random(Math.floor(nodeCount / clusters)) : random(nodeCount);
    const key = `${source}>${target}`;
    if (source === target || seen.has(key)) continue;
    seen.add(key);
    edges.push({ id: key, source: `n${source}`, target: `n${target}`, kind: "calls", weight: 1 + random(8) });
  }
  return { id: "synthetic", nodes, edges };
}
