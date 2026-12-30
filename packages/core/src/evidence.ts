import type { GraphModel } from "./graph.js";
import type { GraphElementRef } from "./selection.js";

/** One labelled line of evidence about a graph element. */
export interface EvidenceRow {
  label: string;
  value: string;
  /** Optional link to the source of the value. */
  href?: string;
}

/** A titled group of evidence rows, as shown in a details panel. */
export interface EvidenceSection {
  title: string;
  rows: readonly EvidenceRow[];
}

/**
 * Supplies graph data and evidence on demand, so a view can open a graph
 * level by level and justify any element without owning the product's data.
 *
 * The contract is domain-neutral: products decide what a level or a row means.
 */
export interface EvidenceProvider {
  /**
   * Loads the graph of one level.
   *
   * @param levelId identifier of a {@link GraphLevel} of the leveled graph.
   * @param parentId when given, restricts the result to the children of this
   *   node of the level above.
   */
  loadLevel(levelId: string, parentId?: string): Promise<GraphModel>;
  /** Describes one node or edge as titled sections of labelled rows. */
  describe(ref: GraphElementRef): Promise<EvidenceSection[]>;
}
