import { defaultIterations, layoutLevel, toGraphology } from "../dist/index.js";
import { generate } from "./generate.mjs";

const graph = toGraphology(generate());
for (let run = 1; run <= 3; run += 1) {
  const start = performance.now();
  await layoutLevel(graph);
  const seconds = ((performance.now() - start) / 1000).toFixed(2);
  console.log(
    `run ${run}: ${graph.order} nodes, ${graph.size} edges, ${defaultIterations(graph.order)} iterations: ${seconds} s`,
  );
}
