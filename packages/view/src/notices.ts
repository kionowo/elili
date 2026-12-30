import type { GraphAttributes, LeveledGraph } from "elili-core";

/**
 * What the drawing does not show, in figures, from the levels' `partial` and
 * the provenance attributes. Empty when nothing is known to be missing.
 */
export function notices(graph: LeveledGraph): string[] {
  const lines: string[] = [];
  for (const level of graph.levels) {
    const partial = level.partial;
    if (partial && partial.shown < partial.total) {
      lines.push(`${level.label}: ${partial.shown} of ${partial.total} shown, ${partial.total - partial.shown} left out.`);
    }
  }

  const attributes: GraphAttributes = graph.provenance?.attributes ?? {};
  if (attributes.complete === false) lines.push("The analysis is incomplete.");
  const skipped = count(attributes.skippedFileCount);
  if (skipped > 0) lines.push(`${skipped} file(s) skipped.`);
  const partialStages = count(attributes.partialAnalysisCount);
  if (partialStages > 0) lines.push(`${partialStages} partial analysis stage(s).`);

  const coverage = attributes.callCoverage;
  if (typeof coverage === "object" && coverage !== null) {
    const calls = coverage as Record<string, unknown>;
    const missing: [string, string][] = [
      ["unresolved", "unresolved"],
      ["undetermined", "undetermined"],
      ["outside", "outside the analysed code"],
      ["excludedByEntityCap", "cut by the entity limit"],
      ["excludedByEdgeCap", "cut by the edge limit"],
    ];
    const parts = missing.filter(([key]) => count(calls[key]) > 0).map(([key, text]) => `${count(calls[key])} ${text}`);
    if (parts.length > 0) lines.push(`Calls not drawn: ${parts.join(", ")}.`);
  }
  return lines;
}

/** The notices in one short line, or an empty string when there are none. */
export function summary(graph: LeveledGraph): string {
  if (notices(graph).length === 0) return "";
  const attributes: GraphAttributes = graph.provenance?.attributes ?? {};
  const parts: string[] = [];
  const skipped = count(attributes.skippedFileCount);
  if (skipped > 0) parts.push(`${short(skipped)} files skipped`);
  const coverage = (attributes.callCoverage ?? {}) as Record<string, unknown>;
  const calls = ["unresolved", "undetermined", "outside", "excludedByEntityCap", "excludedByEdgeCap"].reduce(
    (sum, key) => sum + count(coverage[key]),
    0,
  );
  if (calls > 0) parts.push(`${short(calls)} calls not drawn`);
  const left = graph.levels.reduce((sum, { partial }) => sum + Math.max(0, partial ? partial.total - partial.shown : 0), 0);
  if (left > 0) parts.push(`${short(left)} nodes left out`);
  return parts.length > 0 ? `Partial view: ${parts.join(" · ")}` : "Partial view";
}

function short(value: number): string {
  return value < 10_000 ? String(value) : `${Math.round(value / 1000)}k`;
}

function count(value: unknown): number {
  return typeof value === "number" && value > 0 ? value : 0;
}
