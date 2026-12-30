import {
  validateGraph,
  type EvidenceProvider,
  type EvidenceSection,
  type GraphEdge,
  type GraphElementRef,
  type GraphModel,
  type GraphNode,
  type LeveledGraph,
} from "elili-core";
import { layoutLevel, toGraphology, type Positions } from "elili-graphology";
import Sigma, { DEFAULT_STYLES } from "sigma";
import type { AbstractGraph } from "graphology-types";
import { folderOf, folderOfBubble, folderTrail, folderView, hasFolders, type FolderView } from "./groups.js";
import { fallbackSections, provenanceSections, safeHref } from "./evidence-panel.js";
import { filterChoices, nodeHidden, resolutionOf, type Filters } from "./filters.js";
import { graphIssues, NodeRegistry, scopeKey, scopeModel, type KnownNode, type Scope } from "./levels.js";
import { notices, summary } from "./notices.js";
import { search } from "./search.js";
import { CSS, PALETTE } from "./styles.js";

/** A provider may also search what it has not loaded yet. */
export interface SearchableProvider extends EvidenceProvider {
  search?(query: string): Promise<{ levelId: string; node: GraphNode }[]>;
}

export interface MountOptions {
  graph: LeveledGraph;
  provider?: SearchableProvider;
}

export interface EliliView {
  destroy(): void;
  /** Goes to the level of a node, centres on it and shows its evidence. */
  focus(ref: GraphElementRef): Promise<void>;
  /** Shows a level, restricted to the children of `parentId` when given. */
  setLevel(levelId: string, parentId?: string): Promise<void>;
}

/** Links at rest, and those of a selection by direction. */
const EDGE = "#8c959f66";
const OUTGOING = "#f28e2b";
const INCOMING = "#3aa0d8";

/** Above this, picking edges under the pointer costs too much. */
const MAX_CLICKABLE_EDGES = 5000;
/** How many of the links behind a drawn one are described at a time. */
const LINKS_AT_ONCE = 20;

/** Edge weights are drawn on a logarithmic scale. */
const edgeSize = (weight: unknown): number => 0.5 + 0.6 * Math.log2(1 + (typeof weight === "number" ? Math.max(0, weight) : 1));

export function mount(container: HTMLElement, options: MountOptions): EliliView {
  const { graph: leveled, provider } = options;
  const document = container.ownerDocument;
  const window = document.defaultView as Window & typeof globalThis;
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Node[]): HTMLElementTagNameMap[K] => {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  };

  const breadcrumb = el("nav");
  const input = el("input", { type: "search", placeholder: "Search…", ariaLabel: "Search nodes" });
  const results = el("div", { className: "results", hidden: true });
  const banner = el("div", { className: "banner", hidden: true });
  const chip = el("button", { type: "button", className: "chip", hidden: true, ariaExpanded: "false", onclick: () => {
    banner.hidden = !banner.hidden;
    chip.ariaExpanded = String(!banner.hidden);
  } });
  const canvas = el("div", { className: "canvas" });
  const status = el("div", { className: "status" });
  // Shown over the drawing for as long as it is not the final one.
  const bar = el("progress", { max: 1 });
  const busyText = el("span");
  const busy = el("div", { className: "busy", role: "status", hidden: true }, el("span", { className: "spinner" }), busyText, bar);
  const message = el("div", { className: "message", hidden: true });
  const evidence = el("div");
  const filterBox = el("div");
  const legend = el("div");
  // The view's settings stay in place; what depends on the selection scrolls under them.
  const settings = el("div", { className: "settings" });
  const details = el("div", { className: "details" });
  const root = el(
    "div",
    { className: "elili" },
    el("style", { textContent: CSS }),
    el("header", {}, breadcrumb, chip, input),
    banner,
    el("main", {}, el("div", { className: "stage" }, canvas, status, busy, message, results), el("aside", {}, settings, details)),
  );
  settings.append(filterBox);
  details.append(evidence, legend);
  container.append(root);

  const registry = new NodeRegistry();
  const models = new Map<string, GraphModel>();
  const layouts = new Map<string, Positions>();
  const known: Positions = Object.create(null) as Positions;
  const groups = new Map<string, string>();
  const filters: Filters & { hiddenKinds: Set<string>; hiddenResolutions: Set<string> } = {
    hiddenKinds: new Set(),
    hiddenResolutions: new Set(),
    hideTests: false,
  };
  let renderer: Sigma | undefined;
  let drawn: AbstractGraph | undefined;
  let view: GraphModel | undefined;
  let scope: Scope = { level: 0 };
  let navigation = new AbortController();
  let selection = 0;
  let centreOnClick = false;
  let colourByGroup = false;
  let hideUnlinked = false;
  /** The selected element, and which of a selected node's links are drawn. */
  let chosen: GraphElementRef | undefined;
  let showOutgoing = true;
  let showIncoming = true;
  let onlyLinked = false;
  let byGroup = false;
  /** The folder on screen, while folders are asked for, and the scope's nodes. */
  let found: FolderView | undefined;
  let whole: GraphModel | undefined;
  /** The level as given, before any folding, and its edges once asked for. */
  let given: GraphModel | undefined;
  let givenEdges: Map<string, GraphEdge> | undefined;
  let descending = false;
  /** Whether a node on screen is a folder made here. Its kind cannot tell: the data may use any. */
  const isBubble = (id: string): boolean => found?.members.has(id) ?? false;
  let canGroup = false;
  /** Colours of `attributes.group` in the view on screen, largest first. */
  let groupColours = new Map<string, { colour: string; count: number }>();
  let query = 0;
  let destroyed = false;

  const fail = (title: string, lines: string[]) => {
    message.replaceChildren(el("h3", { textContent: title }), el("ul", {}, ...lines.map((line) => el("li", { textContent: line }))));
    message.hidden = false;
  };

  const issues = graphIssues(leveled);
  const canDraw = document.createElement("canvas").getContext("webgl2") !== null;
  const banners = notices(leveled);
  chip.hidden = banners.length === 0;
  chip.textContent = `ⓘ ${summary(leveled)} ▾`;
  banner.replaceChildren(...banners.map((line) => el("div", { textContent: line })));
  if (issues.length === 0) {
    leveled.levels.forEach((level, index) => registry.add(index, level.model?.nodes ?? []));
    leveled.levels[0].model?.nodes.forEach((node, index) => groups.set(node.id, PALETTE[index % PALETTE.length]));
  }

  const colorOf = (node: GraphNode): string => {
    const top = registry.path(node.id)[0]?.node.id ?? node.id;
    let color = groups.get(top);
    if (!color) groups.set(top, (color = PALETTE[groups.size % PALETTE.length]));
    return color;
  };

  /** Says the drawing is being made, or with no text that it is ready. */
  function working(text?: string): void {
    busy.hidden = text === undefined;
    canvas.classList.toggle("pending", text !== undefined);
    busyText.textContent = text ?? "";
    bar.removeAttribute("value");
  }

  async function load(target: Scope): Promise<{ given: GraphModel; scoped: GraphModel }> {
    const level = leveled.levels[target.level];
    const complete = level.model && !(level.partial && level.partial.shown < level.partial.total && provider && target.parentId !== undefined);
    if (level.model && complete) return { given: level.model, scoped: scopeModel(level.model, target.parentId, registry) };
    if (!provider) throw new Error(`Level "${level.label}" is not loaded and there is no provider.`);
    const key = scopeKey(target);
    let model = models.get(key);
    if (!model) {
      model = await provider.loadLevel(level.id, target.parentId);
      const found = validateGraph(model);
      if (found.length > 0) throw new Error(found.map((issue) => issue.message).join("; "));
      registry.add(target.level, model.nodes.filter((node) => target.parentId === undefined || node.parentId === target.parentId));
      models.set(key, model);
    }
    return { given: model, scoped: scopeModel(model, target.parentId, registry) };
  }

  const viewKey = (target: Scope): string => `${scopeKey(target)}\u0000${byGroup ? (target.opened ?? "*") : ""}`;

  /** Whether double-clicking a node has somewhere to go. */
  function childScope(id: string): Scope | undefined {
    if (found?.members.has(id)) return { ...scope, opened: folderOfBubble(id) };
    const at = registry.get(id)?.level;
    if (at === undefined) return undefined;
    const next = leveled.levels[at + 1];
    if (!next) return undefined;
    const present = next.model?.nodes.some((node) => node.parentId === id);
    const more = provider && (!next.model || (next.partial !== undefined && next.partial.shown < next.partial.total));
    return present || more ? { level: at + 1, parentId: id } : undefined;
  }

  async function show(target: Scope, reveal?: string): Promise<boolean> {
    if (destroyed || issues.length > 0 || !canDraw) return false;
    navigation.abort();
    navigation = new AbortController();
    const { signal } = navigation;
    status.textContent = "Loading…";
    working("Loading…");
    message.hidden = true;
    try {
      // Let the indicator be painted before the work that would hold it back.
      await new Promise((resolve) => window.requestAnimationFrame(() => window.setTimeout(resolve, 0)));
      const { given: source, scoped: loaded } = await load(target);
      if (signal.aborted) return false;
      given = source;
      givenEdges = undefined;
      canGroup = loaded.nodes.length > 30 && hasFolders(loaded);
      whole = loaded;
      // Going to a node opens its folder.
      const goal = reveal === undefined ? undefined : loaded.nodes.find((node) => node.id === reveal);
      const opened = goal ? folderOf(goal) : (target.opened ?? "");
      found = byGroup && canGroup ? folderView(loaded, opened) : undefined;
      scope = { level: target.level, parentId: target.parentId, ...(found && opened ? { opened } : {}) };
      const model = found ? found.model : loaded;
      view = model;
      selection += 1;
      chosen = undefined;
      evidence.replaceChildren();
      renderBreadcrumb();
      renderPanels(model);
      await draw(model, signal);
      return !signal.aborted;
    } catch (error) {
      if (signal.aborted) return false;
      status.textContent = "";
      working();
      fail("This level could not be shown", [error instanceof Error ? error.message : String(error)]);
      return false;
    }
  }

  async function draw(model: GraphModel, signal: AbortSignal): Promise<void> {
    const graph = toGraphology(model);
    const key = viewKey(scope);
    const cached = layouts.get(key);
    const anchors: Positions = Object.create(null) as Positions;
    for (const node of model.nodes) {
      if (node.parentId !== undefined && known[node.parentId]) anchors[node.parentId] = known[node.parentId];
    }
    const start = cached ?? (await layoutLevel(graph, { anchors, iterations: 0, signal }));
    // Radius in pixels, and how much it grows with the degree: the fewer the
    // nodes, the larger each can be.
    const [base, growth] = graph.order <= 50 ? [10, 2] : graph.order <= 500 ? [4, 1.5] : graph.order <= 5000 ? [1.5, 0.7] : [1.5, 0];
    graph.updateEachNodeAttributes((id, attributes) => {
      // A group is as large as what it holds.
      const size =
        isBubble(id) ? 4 + 2.5 * Math.log2(attributes.attributes.members) : base + growth * Math.log2(1 + graph.degree(id));
      return { ...attributes, ...start[id], size, baseSize: size, label: attributes.label ?? id };
    });
    graph.updateEachEdgeAttributes((_id, attributes) => {
      const size = edgeSize(attributes.weight);
      return { ...attributes, size, baseSize: size, color: EDGE, label: undefined };
    });
    drawn = graph;
    paint(graph);
    renderLegend(model);
    render(graph);
    if (cached) {
      working();
      status.textContent = `${graph.order} nodes, ${graph.size} edges`;
      return;
    }
    status.textContent = `Laying out ${graph.order} nodes…`;
    working(`Arranging ${graph.order} nodes…`);
    let moved = Date.now();
    const positions = await layoutLevel(graph, {
      anchors,
      signal,
      onProgress: (done, total, current) => {
        // A long layout shows where it is going, not its starting positions.
        if (graph.order > 5000 && done < total && Date.now() - moved > 4000) {
          const now = current();
          graph.updateEachNodeAttributes((id, attributes) => ({ ...attributes, ...now[id] }));
          renderer?.refresh();
          moved = Date.now();
        }
        bar.value = done / total;
        busyText.textContent = `Arranging ${graph.order} nodes… ${Math.floor((100 * done) / total)} %`;
      },
    });
    layouts.set(key, positions);
    Object.assign(known, positions);
    graph.updateEachNodeAttributes((id, attributes) => ({ ...attributes, ...positions[id] }));
    // Moving the nodes does not move the frame: it was set on their starting
    // positions, so fit it to where they are now.
    renderer?.refresh();
    working();
    status.textContent = `${graph.order} nodes, ${graph.size} edges`;
  }

  /** A node's own group, when the data gives one. */
  const groupOf = (attributes: Record<string, unknown>): string | undefined => {
    const value = (attributes.attributes as Record<string, unknown> | undefined)?.group;
    return typeof value === "string" ? value : undefined;
  };

  /** Colours the drawn nodes, by their top-level ancestor or by their group. */
  function paint(graph: AbstractGraph): void {
    const counts = new Map<string, number>();
    graph.forEachNode((_id, attributes) => {
      const group = groupOf(attributes);
      if (group !== undefined) counts.set(group, (counts.get(group) ?? 0) + 1);
    });
    // Only as many groups as there are colours get one: a repeated colour would mislead.
    groupColours = new Map(
      [...counts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, PALETTE.length)
        .map(([group, count], index) => [group, { colour: PALETTE[index], count }]),
    );
    graph.updateEachNodeAttributes((id, attributes) => {
      const node = registry.get(id)?.node ?? (attributes as unknown as GraphNode);
      let colour = attributes.attributes?.border ? "#8c959f" : colorOf({ ...node, id });
      if (colourByGroup && !found && !attributes.attributes?.border) {
        const group = groupOf(attributes);
        colour = (group !== undefined && groupColours.get(group)?.colour) || "#8c959f";
      }
      return { ...attributes, color: colour, baseColor: colour };
    });
  }

  function render(graph: AbstractGraph): void {
    if (renderer) {
      renderer.setSetting("enableEdgeEvents", graph.size <= MAX_CLICKABLE_EDGES);
      renderer.setGraph(graph as never);
      void renderer.getCamera().animate({ x: 0.5, y: 0.5, ratio: 1 }, { duration: 0 });
    } else {
      renderer = new Sigma(graph as never, canvas, {
        styles: {
          nodes: [DEFAULT_STYLES.nodes, { labelColor: dark ? "#e6edf3" : "#1c2128", backdropColor: dark ? "#161b22" : "#ffffff" }],
          edges: DEFAULT_STYLES.edges,
        } as never,
        // Sizes are in pixels. By default they follow the scale of the positions,
        // which makes a few nodes enormous and many nodes invisible.
        settings: { enableEdgeEvents: graph.size <= MAX_CLICKABLE_EDGES, itemSizesReference: "screen" },
      }) as unknown as Sigma;
      renderer.on("clickNode", ({ node }) => void select({ type: "node", id: node }));
      renderer.on("clickEdge", ({ edge }) => void select({ type: "edge", id: edge }));
      renderer.on("clickStage", () => clearSelection());
      renderer.on("doubleClickNode", ({ node, preventSigmaDefault }) => {
        const target = childScope(node);
        if (!target) return;
        preventSigmaDefault();
        void show(target);
      });
    }
    applyFilters();
  }

  /** The link drawn the other way: it lies under this one, where no click reaches it. */
  function opposite(graph: AbstractGraph, id: string): string | undefined {
    const [source, target] = graph.extremities(id);
    const back = source === target ? undefined : graph.edge(target, source);
    return back === id ? undefined : back;
  }

  /** What the selection keeps: its nodes, and its links by direction. */
  function selected(graph: AbstractGraph): { nodes: Set<string>; edges: Map<string, string> } | undefined {
    if (!chosen) return undefined;
    const nodes = new Set<string>();
    const edges = new Map<string, string>();
    if (chosen.type === "edge") {
      if (!graph.hasEdge(chosen.id)) return undefined;
      edges.set(chosen.id, OUTGOING);
      const back = opposite(graph, chosen.id);
      if (back !== undefined) edges.set(back, INCOMING);
      nodes.add(graph.source(chosen.id)).add(graph.target(chosen.id));
    } else {
      if (!graph.hasNode(chosen.id)) return undefined;
      nodes.add(chosen.id);
      if (showOutgoing) {
        graph.forEachOutboundEdge(chosen.id, (edge, _attributes, _source, target) => {
          edges.set(edge, OUTGOING);
          nodes.add(target);
        });
      }
      if (showIncoming) {
        graph.forEachInboundEdge(chosen.id, (edge, _attributes, source) => {
          edges.set(edge, INCOMING);
          nodes.add(source);
        });
      }
    }
    return { nodes, edges };
  }

  /** Applies the filters and the selection to what is drawn. */
  function applyFilters(): void {
    if (!renderer || !drawn) return;
    const graph = drawn;
    const kept = selected(graph);
    const hiddenNodes: string[] = [];
    const shownNodes: string[] = [];
    graph.forEachNode((id, attributes) => {
      const hide =
        nodeHidden(attributes.kind, attributes.attributes, filters) ||
        (hideUnlinked && graph.degree(id) === 0) ||
        (onlyLinked && kept !== undefined && !kept.nodes.has(id));
      (hide ? hiddenNodes : shownNodes).push(id);
    });
    const gone = new Set(hiddenNodes);
    const hiddenEdges: string[] = [];
    const shownEdges: string[] = [];
    graph.forEachEdge((id, attributes, source, target) => {
      // A drawn link goes only when every link it stands for is filtered out.
      const stands: readonly GraphEdge[] = attributes.merged ?? found?.links.get(id) ?? [attributes as unknown as GraphEdge];
      const filtered = filters.hiddenResolutions.size > 0 && stands.every((edge) => {
        const resolution = resolutionOf(edge.attributes);
        return resolution !== undefined && filters.hiddenResolutions.has(resolution);
      });
      // An edge goes with either of its ends.
      const hide =
        gone.has(source) ||
        gone.has(target) ||
        filtered ||
        (onlyLinked && kept !== undefined && !kept.edges.has(id));
      (hide ? hiddenEdges : shownEdges).push(id);
    });
    renderer.setNodesState(hiddenNodes, { isHidden: true });
    renderer.setNodesState(shownNodes, { isHidden: false });
    renderer.setEdgesState(hiddenEdges, { isHidden: true });
    renderer.setEdgesState(shownEdges, { isHidden: false });

    const grey = dark ? "#30363d" : "#d8dee4";
    const picked = chosen?.type === "node" ? chosen.id : undefined;
    graph.updateEachNodeAttributes((id, attributes) => ({
      ...attributes,
      color: !kept || kept.nodes.has(id) ? attributes.baseColor : grey,
      size: id === picked ? attributes.baseSize * 1.8 : attributes.baseSize,
    }));
    graph.updateEachEdgeAttributes((id, attributes) => {
      const link = kept?.edges.get(id);
      return {
        ...attributes,
        color: !kept ? EDGE : (link ?? "#8c959f14"),
        size: link ? Math.min(attributes.baseSize + 0.6, 2.5) : attributes.baseSize,
      };
    });
  }

  function clearSelection(): void {
    selection += 1;
    chosen = undefined;
    evidence.replaceChildren();
    markChosen();
    applyFilters();
  }

  /** The switches of a selected node's links. */
  function linkSwitches(id: string): Node[] {
    if (!drawn?.hasNode(id)) return [];
    const toggle = (text: string, checked: boolean, change: (checked: boolean) => void, colour?: string) => {
      const box = el("input", { type: "checkbox", checked });
      box.onchange = () => {
        change(box.checked);
        applyFilters();
      };
      const swatch = el("span", { className: "swatch" });
      swatch.style.background = colour ?? "transparent";
      return el("label", {}, box, document.createTextNode(" "), swatch, document.createTextNode(text));
    };
    return [
      el("h3", { textContent: "Links" }),
      toggle(`Outgoing (${drawn.outNeighbors(id).length})`, showOutgoing, (value) => (showOutgoing = value), OUTGOING),
      toggle(`Incoming (${drawn.inNeighbors(id).length})`, showIncoming, (value) => (showIncoming = value), INCOMING),
      toggle("Only linked", onlyLinked, (value) => (onlyLinked = value)),
    ];
  }

  /** Every link a drawn one stands for, as the data gave it: its own ends, attributes and provenance. */
  function originals(id: string): readonly GraphEdge[] {
    const drawnEdge = drawn?.hasEdge(id) ? (drawn.getEdgeAttribute(id, "merged") as readonly GraphEdge[] | undefined) : undefined;
    const edge = view?.edges.find((candidate) => candidate.id === id);
    const stands = found?.links.get(id) ?? drawnEdge ?? (edge ? [edge] : []);
    givenEdges ??= new Map(given?.edges.map((each) => [each.id, each]));
    return stands.map((each) => givenEdges?.get(each.id) ?? each);
  }

  const renderSections = (sections: readonly EvidenceSection[]): Node[] =>
    sections.flatMap((section) => [
      el("h3", { textContent: section.title }),
      el(
        "dl",
        {},
        ...section.rows.flatMap((row) => {
          const href = safeHref(row.href);
          const value = href ? el("dd", {}, el("a", { href, target: "_blank", rel: "noreferrer", textContent: row.value })) : el("dd", { textContent: row.value });
          return [el("dt", { textContent: row.label }), value];
        }),
      ),
    ]);

  const provenanceOf = (element: GraphNode | GraphEdge): EvidenceSection[] =>
    provenanceSections(element.provenance, given?.provenance ?? leveled.provenance);

  /** Describes the links behind a drawn one, each on its own, a few at a time. */
  function linkSheet(links: readonly GraphEdge[], own: number): HTMLElement {
    const sheet = el("div");
    const more = el("button", { type: "button" });
    let shown = 0;
    const next = async (): Promise<void> => {
      const batch = links.slice(shown, shown + LINKS_AT_ONCE);
      more.disabled = true;
      const parts = await Promise.all(
        batch.map(async (link, index) => {
          const title = el("h3", { textContent: links.length > 1 ? `Link ${shown + index + 1} of ${links.length}` : (link.label ?? link.kind) });
          try {
            const described = provider ? await provider.describe({ type: "edge", id: link.id }) : [];
            const facts = fallbackSections(link).map((section) => ({ ...section, title: link.id }));
            return [title, ...renderSections([...facts, ...described, ...provenanceOf(link)])];
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            return [title, el("p", { role: "alert", textContent: `The evidence could not be loaded: ${reason}` })];
          }
        }),
      );
      if (own !== selection) return;
      more.before(...parts.flat());
      shown += batch.length;
      more.disabled = false;
      more.hidden = shown >= links.length;
      more.textContent = `Show more (${links.length - shown} left)`;
    };
    more.onclick = () => void next();
    sheet.append(more);
    void next();
    return sheet;
  }

  /** What a folder says of itself; undefined for anything else. */
  function groupSections(id: string): EvidenceSection[] | undefined {
    const members = found?.members.get(id);
    if (!members) return undefined;
    const listed = members.slice(0, 20).map((node, index) => ({ label: String(index + 1), value: node.label ?? node.id }));
    if (members.length > listed.length) listed.push({ label: "not listed", value: String(members.length - listed.length) });
    return [{ title: `${members.length} inside, most linked first`, rows: listed }];
  }

  /** A selected folder: its subfolders first, each a way down, then its own files. */
  function folderListing(id: string): { subfolders: Node[]; files: EvidenceSection[] } | undefined {
    const bubble = view?.nodes.find((node) => node.id === id);
    if (!found?.members.has(id) || !whole || bubble?.attributes?.border) return undefined;
    const path = folderOfBubble(id);
    const inside = folderView(whole, path);
    const subfolders = [...inside.members.keys()]
      .map(folderOfBubble)
      .filter((child) => child.startsWith(`${path}/`))
      .sort((a, b) => (descending ? -1 : 1) * a.localeCompare(b));
    const files = found.members.get(id)!.filter((node) => folderOf(node) === path);
    const rows = files.slice(0, 20).map((node, index) => ({ label: String(index + 1), value: node.label ?? node.id }));
    if (files.length > rows.length) rows.push({ label: "not listed", value: String(files.length - rows.length) });
    return {
      subfolders:
        subfolders.length === 0
          ? []
          : [
              el("h3", { textContent: `${subfolders.length} subfolder(s)` }),
              ...subfolders.map((child) =>
                el("button", {
                  type: "button",
                  className: "entry",
                  textContent: `${child} (${inside.members.get(`${id.slice(0, id.length - path.length)}${child}`)?.length ?? 0})`,
                  onclick: () => void show({ level: scope.level, parentId: scope.parentId, opened: child }),
                }),
              ),
            ],
      files: files.length === 0 ? [] : [{ title: `${files.length} file(s), most linked first`, rows }],
    };
  }

  async function select(ref: GraphElementRef): Promise<void> {
    const element = ref.type === "node" ? view?.nodes.find((node) => node.id === ref.id) : view?.edges.find((edge) => edge.id === ref.id);
    if (!element || !drawn) return;
    const own = ++selection;
    chosen = ref;
    details.scrollTop = 0;
    markChosen();
    applyFilters();
    if (centreOnClick) centre(ref);
    const title = el("h3", { textContent: element.label ?? element.id });
    const down = ref.type === "node" ? childScope(ref.id) : undefined;
    // The way down stands beside the name it opens.
    const heading = el(
      "div",
      { className: "heading" },
      title,
      ...(down ? [el("button", { type: "button", textContent: "Open", onclick: () => void show(down) })] : []),
    );
    if ("source" in element) {
      const back = opposite(drawn, element.id);
      const links = [...originals(element.id), ...(back === undefined ? [] : originals(back))];
      const name = (id: string) => view?.nodes.find((node) => node.id === id)?.label ?? id;
      title.textContent = `${name(element.source)} ${back === undefined ? "→" : "↔"} ${name(element.target)}`;
      evidence.replaceChildren(
        heading,
        ...(links.length > 1 ? [el("p", { textContent: `This line stands for ${links.length} links${back === undefined ? "" : ", in both directions"}, each described below.` })] : []),
        linkSheet(links, own),
      );
      return;
    }
    evidence.replaceChildren(heading, el("p", { textContent: "Loading…" }));
    let sections: EvidenceSection[];
    try {
      sections = groupSections(element.id) ?? (provider ? await provider.describe(ref) : fallbackSections(element));
    } catch (error) {
      if (own === selection) {
        const reason = error instanceof Error ? error.message : String(error);
        evidence.replaceChildren(heading, el("p", { role: "alert", textContent: `The evidence could not be loaded: ${reason}` }));
      }
      return;
    }
    if (own !== selection) return;
    const listing = ref.type === "node" ? folderListing(ref.id) : undefined;
    if (listing) sections = listing.files;
    evidence.replaceChildren(
      heading,
      el("p", { textContent: "Grey is not linked to the selection. Click the background to clear." }),
      ...(typeof element.attributes?.group === "string" ? [el("p", { textContent: `Group: ${element.attributes.group}` })] : []),
      ...(ref.type === "node" ? linkSwitches(ref.id) : []),
      ...(listing?.subfolders ?? []),
      ...renderSections(sections),
      ...(isBubble(element.id) ? [] : renderSections(provenanceOf(element))),
    );
  }

  function renderBreadcrumb(): void {
    const steps: { label: string; scope: Scope }[] = [];
    if (scope.opened !== undefined && whole) {
      for (const folder of folderTrail(whole, scope.opened)) {
        steps.push({ label: folder, scope: { level: scope.level, parentId: scope.parentId, opened: folder } });
      }
    }
    for (let step: Scope | undefined = { level: scope.level, parentId: scope.parentId }; step; step = registry.parentScope(step)) {
      const parent = step.parentId === undefined ? undefined : registry.get(step.parentId)?.node;
      const label = parent ? (parent.label ?? parent.id) : (leveled.levels[step.level]?.label ?? "");
      steps.unshift({ label, scope: step });
    }
    breadcrumb.replaceChildren(
      ...steps.flatMap((step, index) => [
        ...(index > 0 ? [el("span", { textContent: "›" })] : []),
        el("button", { type: "button", textContent: step.label, onclick: () => void show(step.scope) }),
      ]),
    );
  }

  function renderPanels(model: GraphModel): void {
    // Folder bubbles are a way in, not a kind to filter out.
    const choices = filterChoices({ ...model, nodes: model.nodes.filter((node) => !isBubble(node.id)) });
    const checkbox = (text: string, checked: boolean, change: (checked: boolean) => void) => {
      const box = el("input", { type: "checkbox", checked });
      box.onchange = () => {
        change(box.checked);
        applyFilters();
      };
      return el("label", {}, box, document.createTextNode(` ${text}`));
    };
    const toggle = (set: Set<string>, value: string) => (checked: boolean) => {
      if (checked) set.delete(value);
      else set.add(value);
    };
    const centring = el("input", { type: "checkbox", checked: centreOnClick });
    centring.onchange = () => (centreOnClick = centring.checked);
    const grouping = () => {
      const box = el("input", { type: "checkbox", checked: byGroup });
      box.onchange = () => {
        byGroup = box.checked;
        void show({ level: scope.level, parentId: scope.parentId });
      };
      return el("label", {}, box, document.createTextNode(" Browse by folder"));
    };
    const colouring = (shown: GraphModel) => {
      const box = el("input", { type: "checkbox", checked: colourByGroup });
      box.onchange = () => {
        colourByGroup = box.checked;
        if (!drawn) return;
        paint(drawn);
        renderLegend(shown);
        clearSelection();
      };
      return el("label", {}, box, document.createTextNode(" Colour by group"));
    };
    const linked = new Set(model.edges.flatMap((edge) => [edge.source, edge.target]));
    const unlinked = model.nodes.filter((node) => !linked.has(node.id)).length;
    filterBox.replaceChildren(
      el("h3", { textContent: "View" }),
      el("label", {}, centring, document.createTextNode(" Center on click")),
      ...(canGroup ? [grouping()] : []),
      ...(!found && model.nodes.some((node) => typeof node.attributes?.group === "string") ? [colouring(model)] : []),
      ...(unlinked > 0 ? [checkbox(`Hide unlinked (${unlinked})`, hideUnlinked, (checked) => (hideUnlinked = checked))] : []),
      ...(choices.kinds.length > 1 || choices.resolutions.length > 1 || choices.hasTests ? [el("h3", { textContent: "Show" })] : []),
      ...(choices.kinds.length < 2 ? [] : choices.kinds).map((kind) => checkbox(kind, !filters.hiddenKinds.has(kind), toggle(filters.hiddenKinds, kind))),
      ...(choices.resolutions.length < 2 ? [] : choices.resolutions).map((value) =>
        checkbox(`${value} edges`, !filters.hiddenResolutions.has(value), toggle(filters.hiddenResolutions, value)),
      ),
      ...(choices.hasTests ? [checkbox("tests", !filters.hideTests, (checked) => (filters.hideTests = !checked))] : []),
    );
  }

  /** Shows in the folder list which one is selected. */
  function markChosen(): void {
    for (const entry of legend.querySelectorAll<HTMLElement>("button.entry")) {
      entry.ariaPressed = String(entry.dataset.id === chosen?.id);
    }
  }

  function renderLegend(model: GraphModel): void {
    const entries = new Map<string, string>();
    /** The node an entry selects, for folders. */
    const ids = new Map<string, string>();
    // The folders stand above the selection's sheet, the groups below it.
    if (found) details.prepend(legend);
    else details.append(legend);
    if (found) {
      for (const node of model.nodes) {
        if (!isBubble(node.id) || node.attributes?.border) continue;
        entries.set(node.label ?? node.id, colorOf(node));
        ids.set(node.label ?? node.id, node.id);
      }
    } else if (colourByGroup) {
      for (const [group, { colour, count }] of groupColours) entries.set(`${group} (${count})`, colour);
      if (model.nodes.some((node) => typeof node.attributes?.group === "string" && !groupColours.has(node.attributes.group))) {
        entries.set("other", "#8c959f");
      }
    } else {
      for (const node of model.nodes) {
        if (node.attributes?.border) continue;
        const top = registry.path(node.id)[0]?.node ?? node;
        entries.set(top.label ?? top.id, colorOf(node));
      }
    }
    const sorted = [...entries].sort(([a], [b]) => (a === "other" ? 1 : b === "other" ? -1 : (descending ? -1 : 1) * a.localeCompare(b)));
    legend.replaceChildren(
      el(
        "div",
        { className: "heading" },
        el("h3", { textContent: found ? "Folders" : "Groups" }),
        el("button", {
          type: "button",
          textContent: descending ? "Z→A" : "A→Z",
          title: "Reverse the order",
          onclick: () => {
            descending = !descending;
            renderLegend(model);
          },
        }),
      ),
      ...sorted.slice(0, 200).map(([label, color]) => {
        const swatch = el("span", { className: "swatch" });
        swatch.style.background = color;
        const id = ids.get(label);
        if (id === undefined) return el("div", {}, swatch, document.createTextNode(label));
        const entry = el("button", { type: "button", className: "entry", onclick: () => void select({ type: "node", id }) }, swatch, document.createTextNode(label));
        entry.dataset.id = id;
        return entry;
      }),
      ...(sorted.length > 200 ? [el("div", { textContent: `… and ${sorted.length - 200} more` })] : []),
    );
  }

  /** Moves the camera to a node; an edge or an absent node stays where it is. */
  function centre(ref: GraphElementRef): void {
    if (ref.type !== "node" || !renderer || !drawn?.hasNode(ref.id)) return;
    renderer.refresh();
    const { x, y } = drawn.getNodeAttributes(ref.id);
    const centred = renderer.viewportToFramedGraph(renderer.graphToViewport({ x, y }));
    // Close up on large graphs, the whole of a small one.
    const ratio = Math.min(1, Math.max(0.08, Math.sqrt(30 / drawn.order)));
    void renderer.getCamera().animate({ ...centred, ratio }, { duration: 400 });
  }

  async function focus(ref: GraphElementRef): Promise<void> {
    if (ref.type === "edge") return select(ref);
    const entry = registry.get(ref.id);
    if (!entry) return;
    const target: Scope = { level: entry.level, parentId: entry.node.parentId };
    const here = view && scopeKey(target) === scopeKey(scope) && view.nodes.some((node) => node.id === ref.id);
    if (!here && !(await show(target, ref.id))) return;
    centre(ref);
    await select(ref);
  }

  async function runSearch(): Promise<void> {
    const text = input.value.trim();
    const own = ++query;
    const local: KnownNode[] = search(text, registry.values());
    list(local);
    if (!text || !provider?.search) return;
    try {
      const remote = await provider.search(text);
      if (own !== query) return;
      const extra = remote.flatMap(({ levelId, node }) => {
        const level = leveled.levels.findIndex((candidate) => candidate.id === levelId);
        return level < 0 || registry.get(node.id) ? [] : [{ node, level }];
      });
      list(search(text, [...local, ...extra]));
    } catch (error) {
      if (own === query) results.append(el("p", { role: "alert", textContent: `Search failed: ${String(error)}` }));
    }
  }

  function list(found: KnownNode[]): void {
    results.hidden = input.value.trim() === "";
    results.replaceChildren(
      ...(found.length === 0 ? [el("p", { textContent: "No match." })] : []),
      ...found.map(({ node, level }) =>
        el("button", {
          type: "button",
          textContent: `${node.label ?? node.id} · ${leveled.levels[level].label}`,
          title: node.id,
          onclick: () => {
            results.hidden = true;
            registry.add(level, [node]);
            void focus({ type: "node", id: node.id });
          },
        }),
      ),
    );
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Backspace" && event.key !== "BrowserBack") return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.("input,textarea,select,[contenteditable]")) return;
    let up = registry.parentScope(scope);
    if (scope.opened !== undefined && whole) {
      const above = folderTrail(whole, scope.opened).at(-2);
      up = { level: scope.level, parentId: scope.parentId, ...(above === undefined ? {} : { opened: above }) };
    }
    if (!up) return;
    event.preventDefault();
    void show(up);
  };

  input.oninput = () => void runSearch();
  input.onkeydown = (event) => {
    if (event.key === "Enter") results.querySelector("button")?.click();
    if (event.key === "Escape") results.hidden = true;
  };
  window.addEventListener("keydown", onKey);

  if (issues.length > 0) fail("This graph cannot be drawn", issues);
  else if (!canDraw) fail("WebGL is not available", ["This viewer needs WebGL 2 to draw."]);
  else void show({ level: 0 });

  return {
    destroy() {
      destroyed = true;
      navigation.abort();
      selection += 1;
      window.removeEventListener("keydown", onKey);
      renderer?.kill();
      root.remove();
    },
    focus,
    async setLevel(levelId, parentId) {
      const level = leveled.levels.findIndex((candidate) => candidate.id === levelId);
      if (level < 0) throw new RangeError(`Unknown level: ${levelId}`);
      await show({ level, parentId });
    },
  };
}
