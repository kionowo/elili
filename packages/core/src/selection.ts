export type GraphElementRef =
  | { type: "node"; id: string }
  | { type: "edge"; id: string };

export interface GraphSelection {
  selected: readonly GraphElementRef[];
  hovered?: GraphElementRef;
  focused?: GraphElementRef;
}

export type GraphSelectionEvent =
  | { type: "replace"; element: GraphElementRef }
  | { type: "toggle"; element: GraphElementRef }
  | { type: "hover"; element?: GraphElementRef }
  | { type: "focus"; element?: GraphElementRef }
  | { type: "clear" };

export const emptyGraphSelection = (): GraphSelection => ({ selected: [] });

export function reduceGraphSelection(
  current: GraphSelection,
  event: GraphSelectionEvent,
): GraphSelection {
  switch (event.type) {
    case "replace":
      return { ...current, selected: [event.element], focused: event.element };
    case "toggle": {
      const exists = current.selected.some((item) => item.type === event.element.type && item.id === event.element.id);
      const selected = exists
        ? current.selected.filter((item) => item.type !== event.element.type || item.id !== event.element.id)
        : [...current.selected, event.element];
      return { ...current, selected };
    }
    case "hover":
      return { ...current, hovered: event.element };
    case "focus":
      return { ...current, focused: event.element };
    case "clear":
      return emptyGraphSelection();
  }
}