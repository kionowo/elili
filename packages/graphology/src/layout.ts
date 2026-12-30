import type { AbstractGraph as Graph } from "graphology-types";
import forceAtlas2, { type ForceAtlas2Settings } from "graphology-layout-forceatlas2";
import helpers from "graphology-layout-forceatlas2/helpers.js";
import iterate from "graphology-layout-forceatlas2/iterate.js";
import workerFunction from "graphology-layout-forceatlas2/webworker.js";

export interface Position {
  x: number;
  y: number;
}

/** Positions by node id. */
export type Positions = Record<string, Position>;

export interface LayoutOptions {
  /**
   * Positions of the parents, by parent id: typically the result of the layout
   * of the level above. A node whose `parentId` is listed starts next to it.
   */
  anchors?: Positions;
  /** ForceAtlas2 iterations. Defaults to {@link defaultIterations}; 0 returns the starting positions. */
  iterations?: number;
  /** Overrides of the settings inferred from the graph size. */
  settings?: ForceAtlas2Settings;
  /** Told how many of the iterations are done, as the layout advances. */
  onProgress?: (done: number, total: number, positions: () => Positions) => void;
  /** Cancels the layout: the promise rejects with the signal's reason. */
  signal?: AbortSignal;
}

/** Number of nodes above which the Barnes-Hut approximation is turned on. */
const BARNES_HUT_THRESHOLD = 500;
/** Longest synchronous slice before yielding, so that an abort can be delivered. */
const SLICE_MS = 30;
/** Fields per node in the ForceAtlas2 matrix, x and y first. */
const NODE_STRIDE = 10;

/** The defaults ForceAtlas2 applies under the given settings: its internals need them all. */
const FORCEATLAS2_DEFAULTS: ForceAtlas2Settings = {
  linLogMode: false,
  outboundAttractionDistribution: false,
  adjustSizes: false,
  edgeWeightInfluence: 1,
  barnesHutTheta: 0.5,
};

/** Fewer on large graphs, where each one is slow: a rougher drawing soon beats a finer one late. */
export function defaultIterations(order: number): number {
  if (order <= 500) return 500;
  if (order <= 5000) return 200;
  if (order <= 20_000) return 100;
  return 60;
}

/**
 * Computes ForceAtlas2 positions for one level. The same graph and options
 * give the same positions. Runs in a Web Worker in a browser, synchronously
 * (in slices) elsewhere. The graph itself is not modified.
 *
 * With `anchors`, the result is also translated so that the anchored nodes are
 * centred on their parents.
 */
export async function layoutLevel(graph: Graph, options: LayoutOptions = {}): Promise<Positions> {
  const { anchors, signal } = options;
  signal?.throwIfAborted();

  const ids = graph.nodes();
  const iterations = options.iterations ?? defaultIterations(ids.length);
  if (!Number.isInteger(iterations) || iterations < 0) {
    throw new RangeError(`iterations must be a non-negative integer, got ${iterations}`);
  }

  const parents = ids.map((id) => parentAnchor(graph, id, anchors));
  const matrices = helpers.graphToByteArrays(graph, edgeWeight);
  seed(matrices.nodes, ids, parents, spreadAround(anchors));

  let nodes = matrices.nodes;
  if (ids.length > 0 && iterations > 0) {
    const settings = {
      ...FORCEATLAS2_DEFAULTS,
      ...forceAtlas2.inferSettings(ids.length),
      barnesHutOptimize: ids.length > BARNES_HUT_THRESHOLD,
      ...options.settings,
    };
    const run = typeof window !== "undefined" && typeof Worker !== "undefined" ? runInWorker : runHere;
    const report = options.onProgress;
    const onSlice = report && ((done: number, current: Float32Array) => report(done, iterations, () => collect(current, ids, parents)));
    nodes = await run(settings, nodes, matrices.edges, iterations, signal, onSlice);
  }

  return collect(nodes, ids, parents);
}

/** Aggregated weights can be large: attraction grows with their logarithm. */
function edgeWeight(_edge: string, attributes: Record<string, unknown>): number {
  const weight = attributes.weight;
  return typeof weight === "number" && weight >= 0 ? Math.log2(1 + weight) : 1;
}

function parentAnchor(graph: Graph, id: string, anchors: Positions | undefined): Position | undefined {
  const parentId: unknown = graph.getNodeAttribute(id, "parentId");
  if (!anchors || typeof parentId !== "string") return undefined;
  return Object.prototype.hasOwnProperty.call(anchors, parentId) ? anchors[parentId] : undefined;
}

/** How far from its parent a child may start: small against the parent level. */
function spreadAround(anchors: Positions | undefined): number {
  const points = Object.values(anchors ?? {});
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    [minX, minY, maxX, maxY] = [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x), Math.max(maxY, y)];
  }
  const diagonal = points.length > 1 ? Math.hypot(maxX - minX, maxY - minY) : 0;
  return diagonal > 0 ? diagonal * 0.02 : 10;
}

/** FNV-1a, 32 bits. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), 0x01000193);
  }
  return value >>> 0;
}

/** Writes the starting positions: a point of a disc, drawn from the node id. */
function seed(nodes: Float32Array, ids: string[], parents: (Position | undefined)[], spread: number): void {
  const wide = 10 * Math.sqrt(ids.length);
  ids.forEach((id, index) => {
    const angle = (hash(id) / 2 ** 32) * 2 * Math.PI;
    const depth = Math.sqrt(hash(`${id}\u0000r`) / 2 ** 32);
    const parent = parents[index];
    const radius = depth * (parent ? spread : wide);
    nodes[index * NODE_STRIDE] = (parent?.x ?? 0) + radius * Math.cos(angle);
    nodes[index * NODE_STRIDE + 1] = (parent?.y ?? 0) + radius * Math.sin(angle);
  });
}

function collect(nodes: Float32Array, ids: string[], parents: (Position | undefined)[]): Positions {
  let [dx, dy, anchored] = [0, 0, 0];
  parents.forEach((parent, index) => {
    if (!parent) return;
    dx += parent.x - nodes[index * NODE_STRIDE];
    dy += parent.y - nodes[index * NODE_STRIDE + 1];
    anchored += 1;
  });
  if (anchored > 0) [dx, dy] = [dx / anchored, dy / anchored];

  return Object.fromEntries(
    ids.map((id, index) => [id, { x: nodes[index * NODE_STRIDE] + dx, y: nodes[index * NODE_STRIDE + 1] + dy }]),
  );
}

type Runner = (
  settings: ForceAtlas2Settings,
  nodes: Float32Array,
  edges: Float32Array,
  iterations: number,
  signal: AbortSignal | undefined,
  onSlice: ((done: number, nodes: Float32Array) => void) | undefined,
) => Promise<Float32Array>;

const runHere: Runner = async (settings, nodes, edges, iterations, signal, onSlice) => {
  let sliceStart = Date.now();
  for (let done = 0; done < iterations; done += 1) {
    if (Date.now() - sliceStart >= SLICE_MS) {
      onSlice?.(done, nodes);
      await new Promise((resolve) => setTimeout(resolve, 0));
      signal?.throwIfAborted();
      sliceStart = Date.now();
    }
    iterate(settings, nodes, edges);
  }
  onSlice?.(iterations, nodes);
  return nodes;
};

/**
 * What the worker runs: ForceAtlas2's own worker, driven for many iterations
 * per message, so that the page is not asked between two of them.
 */
const DRIVER = `
  const outer = self;
  let step;
  run({ addEventListener: (_type, listener) => (step = listener), postMessage: () => {} });
  outer.onmessage = ({ data: { settings, nodes, edges, count } }) => {
    const start = Date.now();
    let done = 0;
    do {
      step({ data: { settings, nodes, edges: done === 0 ? edges : undefined } });
      done += 1;
    } while (done < count && Date.now() - start < 250);
    outer.postMessage({ nodes, done }, [nodes]);
  };
`;

function createWorker(): Worker {
  const source = `(function (run) {${DRIVER}})(function (self) { (${workerFunction.toString()}).call(self); });`;
  const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  return worker;
}

const runInWorker: Runner = (settings, nodes, edges, iterations, signal, onSlice) =>
  new Promise((resolve, reject) => {
    const worker = createWorker();
    let done = 0;
    const finish = () => {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      finish();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", abort, { once: true });
    worker.onerror = (event) => {
      finish();
      reject(new Error(`ForceAtlas2 worker failed: ${event.message}`));
    };
    worker.onmessage = (event: MessageEvent<{ nodes: ArrayBuffer; done: number }>) => {
      const result = new Float32Array(event.data.nodes);
      done += event.data.done;
      onSlice?.(done, result);
      if (done >= iterations) {
        finish();
        resolve(result);
      } else {
        worker.postMessage({ settings, nodes: result.buffer, count: iterations - done }, [result.buffer]);
      }
    };
    worker.postMessage({ settings, nodes: nodes.buffer, edges: edges.buffer, count: iterations }, [nodes.buffer, edges.buffer]);
  });
