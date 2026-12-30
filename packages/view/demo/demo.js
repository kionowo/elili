/** Demo provider: answers from the file itself. */
let current;

function providerFor(graph) {
  const level = (id) => graph.levels.find((candidate) => candidate.id === id);
  return {
    async loadLevel(levelId) {
      const model = level(levelId)?.model;
      if (!model) throw new Error(`The file holds no data for level "${levelId}".`);
      return model;
    },
    async describe(ref) {
      // The viewer already shows a link's own facts and provenance.
      if (ref.type === "edge") return [];
      for (const { label, model } of graph.levels) {
        const node = model?.nodes.find((item) => item.id === ref.id);
        if (!node) continue;
        const facts = { level: label, kind: node.kind, ...node.attributes };
        facts.incoming = model.edges.filter((edge) => edge.target === ref.id).length;
        facts.outgoing = model.edges.filter((edge) => edge.source === ref.id).length;
        return [{ title: "Facts", rows: Object.entries(facts).map(([key, value]) => ({ label: key, value: String(value) })) }];
      }
      return [];
    },
  };
}

function open(graph) {
  current?.destroy();
  current = window.Elili.mount(document.getElementById("view"), { graph, provider: providerFor(graph) });
}

open(inventedCity());

document.getElementById("file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const error = document.getElementById("error");
  error.textContent = "";
  try {
    const graph = JSON.parse(await file.text());
    if (!Array.isArray(graph?.levels)) throw new Error("expected an object with a `levels` array");
    open(graph);
  } catch (reason) {
    error.textContent = `Could not open this file: ${reason.message}`;
  }
});
