import type { GraphNode } from "elili-core";

/**
 * Fuzzy score of `query` against `text`, higher is better, undefined when the
 * characters of the query do not appear in order.
 */
export function score(query: string, text: string): number | undefined {
  const needle = query.toLowerCase();
  const haystack = text.toLowerCase();
  if (!needle) return undefined;
  const at = haystack.indexOf(needle);
  // Among substring matches the shortest text is the closest to what was typed.
  if (at >= 0) return 1000 - (haystack.length - needle.length) - at / 1000 + (haystack === needle ? 1000 : 0);

  let from = 0;
  let gaps = 0;
  for (const character of needle) {
    const found = haystack.indexOf(character, from);
    if (found < 0) return undefined;
    gaps += found - from;
    from = found + 1;
  }
  return 500 - gaps - haystack.length / 100;
}

/** The best matches on `label` or `id`, best first. */
export function search<T extends { node: GraphNode }>(query: string, candidates: Iterable<T>, limit = 20): T[] {
  const scored: { item: T; value: number }[] = [];
  for (const item of candidates) {
    const label = score(query, item.node.label ?? "");
    const id = score(query, item.node.id);
    if (label === undefined && id === undefined) continue;
    // A match on the label counts for more than one on the id.
    scored.push({ item, value: Math.max(label === undefined ? -Infinity : label + 10, id ?? -Infinity) });
  }
  return scored
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map((entry) => entry.item);
}
