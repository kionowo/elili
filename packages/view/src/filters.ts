import type { GraphModel } from "elili-core";

export interface Filters {
  hiddenKinds: ReadonlySet<string>;
  hiddenResolutions: ReadonlySet<string>;
  hideTests: boolean;
}

export function resolutionOf(attributes: Readonly<Record<string, unknown>> | undefined): string | undefined {
  return typeof attributes?.resolution === "string" ? attributes.resolution : undefined;
}

/** The values a filter panel can offer for one view. */
export function filterChoices(model: GraphModel): { kinds: string[]; resolutions: string[]; hasTests: boolean } {
  const kinds = new Set(model.nodes.map((node) => node.kind));
  const resolutions = new Set(model.edges.map((edge) => resolutionOf(edge.attributes)).filter((value) => value !== undefined));
  return {
    kinds: [...kinds].sort(),
    resolutions: [...resolutions].sort(),
    hasTests: model.nodes.some((node) => node.attributes?.test === true),
  };
}

export function nodeHidden(kind: string, attributes: Readonly<Record<string, unknown>> | undefined, filters: Filters): boolean {
  return filters.hiddenKinds.has(kind) || (filters.hideTests && attributes?.test === true);
}
