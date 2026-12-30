/**
 * Browses the nodes by their `attributes.group`, read as a folder path: one
 * folder shows its own nodes, and one node per subfolder holding the rest.
 */
import type { GraphEdge, GraphModel, GraphNode } from "elili-core";

export const GROUP_KIND = "group";
const NODE = "group:";
const LINK = "group-link:";

export const isGroupLink = (id: string): boolean => id.startsWith(LINK);

/** The folder of a node; the root, and a node without a group, is `""`. */
export function folderOf(node: GraphNode): string {
  const group = node.attributes?.group;
  return typeof group === "string" && group !== "." ? group : "";
}

export interface FolderView {
  /**
   * The nodes of the folder itself, one node per subfolder and, marked
   * `attributes.border`, one per outside folder they are linked with. A link to
   * or from a folder node stands for all the links it counts in its weight.
   */
  model: GraphModel;
  /** Every node beneath each folder node, most linked first; of an outside one, those linked. */
  members: ReadonlyMap<string, readonly GraphNode[]>;
  /** Every link a link to or from a folder node stands for. */
  links: ReadonlyMap<string, readonly GraphEdge[]>;
}

/** Whether there are folders to browse. */
export function hasFolders(model: GraphModel): boolean {
  return model.nodes.some((node) => folderOf(node) !== "");
}

/** The longest folder all of these are in. */
function common(folders: readonly string[]): string {
  const first = folders[0].split("/");
  let length = first.length;
  for (const folder of folders) {
    const parts = folder.split("/");
    let same = 0;
    while (same < length && parts[same] === first[same]) same += 1;
    length = same;
  }
  return first.slice(0, length).join("/");
}

/**
 * Shows `folder`, the root when empty. A subfolder that only leads to another
 * is skipped: its node is named after the deepest folder holding all of it.
 */
export function folderView(model: GraphModel, folder = ""): FolderView {
  const degree = new Map<string, number>();
  for (const { source, target } of model.edges) {
    if (source === target) continue;
    degree.set(source, (degree.get(source) ?? 0) + 1);
    degree.set(target, (degree.get(target) ?? 0) + 1);
  }

  const direct: GraphNode[] = [];
  const children = new Map<string, GraphNode[]>();
  const depth = folder === "" ? 0 : folder.split("/").length;
  for (const node of model.nodes) {
    const own = folderOf(node);
    if (own === folder) direct.push(node);
    else if (folder === "" || own.startsWith(`${folder}/`)) {
      const child = own.split("/").slice(0, depth + 1).join("/");
      const list = children.get(child);
      if (list) list.push(node);
      else children.set(child, [node]);
    }
  }

  const home = new Map<string, string>(direct.map((node) => [node.id, node.id]));
  const members = new Map<string, GraphNode[]>();
  const bubbles: GraphNode[] = [];
  for (const list of children.values()) {
    const path = common(list.map(folderOf));
    const id = `${NODE}${path}`;
    list.sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0));
    for (const node of list) home.set(node.id, id);
    members.set(id, list);
    bubbles.push({ id, kind: GROUP_KIND, label: `${path} (${list.length})`, attributes: { members: list.length, group: path } });
  }

  // What the folder is linked with outside it, folded where the two paths part.
  const outside = new Map<string, Set<GraphNode>>();
  if (folder !== "") {
    const byId = new Map(model.nodes.map((node) => [node.id, node]));
    const here = folder.split("/");
    const stand = (id: string): string | undefined => {
      const node = byId.get(id);
      if (!node) return undefined;
      const parts = folderOf(node).split("/");
      let same = 0;
      while (same < here.length && parts[same] === here[same]) same += 1;
      const path = parts.slice(0, same + 1).join("/");
      const bubble = `${NODE}${path}`;
      const list = outside.get(bubble) ?? new Set<GraphNode>();
      outside.set(bubble, list.add(node));
      return bubble;
    };
    for (const { source, target } of model.edges) {
      if (home.has(source) && !home.has(target)) stand(target);
      else if (home.has(target) && !home.has(source)) stand(source);
    }
    for (const [id, list] of outside) {
      const path = id.slice(NODE.length);
      for (const node of list) home.set(node.id, id);
      members.set(id, [...list].sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)));
      bubbles.push({
        id,
        kind: GROUP_KIND,
        label: `↗ ${path === "" ? "(root)" : path} (${list.size})`,
        attributes: { members: list.size, group: path, border: true },
      });
    }
  }

  const edges: GraphEdge[] = [];
  const links = new Map<string, GraphEdge>();
  const originals = new Map<string, GraphEdge[]>();
  for (const edge of model.edges) {
    const source = home.get(edge.source);
    const target = home.get(edge.target);
    // Wholly outside the folder, or inside one folder node: nothing to draw here.
    if (source === undefined || target === undefined) continue;
    if (outside.has(source) && outside.has(target)) continue;
    if (!members.has(source) && !members.has(target)) edges.push(edge);
    else if (source !== target) {
      const id = `${LINK}${source}>${target}`;
      const list = originals.get(id);
      if (list) list.push(edge);
      else originals.set(id, [edge]);
      links.set(id, { id, source, target, kind: "links", weight: (links.get(id)?.weight ?? 0) + (edge.weight ?? 1) });
    }
  }

  return { model: { ...model, nodes: [...direct, ...bubbles], edges: [...edges, ...links.values()] }, members, links: originals };
}

/** The folder a subfolder node stands for. */
export const folderOfBubble = (id: string): string => id.slice(NODE.length);

/** The folders to go through from the root to reach `folder`, `folder` last. */
export function folderTrail(model: GraphModel, folder: string): string[] {
  const trail: string[] = [];
  for (let current = ""; current !== folder; ) {
    const next = [...folderView(model, current).members.keys()]
      .map(folderOfBubble)
      // Only what is beneath: the outside folders are not on the way down.
      .filter((path) => current === "" || path.startsWith(`${current}/`))
      .find((path) => folder === path || folder.startsWith(`${path}/`));
    if (next === undefined) {
      trail.push(folder);
      break;
    }
    trail.push(next);
    current = next;
  }
  return trail;
}
