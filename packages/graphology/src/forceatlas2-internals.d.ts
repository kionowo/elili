declare module "graphology-layout-forceatlas2/helpers.js" {
  import type { AbstractGraph as Graph } from "graphology-types";
  interface Matrices {
    nodes: Float32Array;
    edges: Float32Array;
  }
  const helpers: {
    graphToByteArrays(graph: Graph, getEdgeWeight: (edge: string, attributes: Record<string, unknown>) => number): Matrices;
  };
  export default helpers;
}

declare module "graphology-layout-forceatlas2/iterate.js" {
  const iterate: (settings: object, nodes: Float32Array, edges: Float32Array) => void;
  export default iterate;
}

declare module "graphology-layout-forceatlas2/webworker.js" {
  const worker: () => void;
  export default worker;
}
