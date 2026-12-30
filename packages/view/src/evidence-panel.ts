import type { EvidenceSection, GraphEdge, GraphNode, GraphProvenance } from "elili-core";

/**
 * Links a panel may open. They come from the data: never a script URL, and of
 * the editor's own scheme only what opens a file.
 */
export function safeHref(href: string | undefined): string | undefined {
  return href !== undefined && /^(https?:|file:|vscode:\/\/file\/)/i.test(href) ? href : undefined;
}

/** What the view can say of an element when no provider describes it. */
export function fallbackSections(element: GraphNode | GraphEdge): EvidenceSection[] {
  const rows = [
    { label: "id", value: element.id },
    { label: "kind", value: element.kind },
    ...("source" in element ? [{ label: "from", value: element.source }, { label: "to", value: element.target }] : []),
    ...("weight" in element && element.weight !== undefined ? [{ label: "weight", value: String(element.weight) }] : []),
    ...Object.entries(element.attributes ?? {}).map(([label, value]) => ({
      label,
      value: typeof value === "string" ? value : JSON.stringify(value),
    })),
  ];
  return [{ title: element.label ?? element.id, rows }];
}

/**
 * Where an element says it comes from, else where its graph does. It is what the
 * producer declared: the view checks neither origin nor integrity.
 */
export function provenanceSections(own: GraphProvenance | undefined, ofGraph: GraphProvenance | undefined): EvidenceSection[] {
  const provenance = own ?? ofGraph;
  if (!provenance) return [];
  const rows = [
    { label: "producer", value: provenance.producer },
    ...(["snapshotId", "capturedAt", "source"] as const).flatMap((label) => {
      const value = provenance[label];
      return value === undefined ? [] : [{ label, value }];
    }),
    // A graph's attributes describe the whole of it, not this element.
    ...Object.entries((own && own.attributes) ?? {}).map(([label, value]) => ({
      label,
      value: typeof value === "string" ? value : JSON.stringify(value),
    })),
  ];
  return [{ title: own ? "Provenance (declared, not verified)" : "Provenance of the graph (declared, not verified)", rows }];
}
