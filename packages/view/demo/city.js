/**
 * An invented city, the same at every load: districts, their places, and what
 * each place offers. Two sources describe the links, and often both describe
 * the same one: the viewer draws a single line and keeps each account.
 */
function inventedCity() {
  let state = 7;
  const random = (bound) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * bound);
  };
  const districts = ["Harbour", "Hilltop", "Old Town", "Riverside"];
  const quarters = ["north", "south", "market"];
  const kinds = ["library", "workshop", "garden", "station", "bakery", "school"];
  const offers = ["morning", "evening", "weekend"];
  const survey = { producer: "street survey", snapshotId: "walk-12", capturedAt: "2026-05-04T09:00:00Z", source: "invented data" };
  const register = { producer: "city register", snapshotId: "edition-3", capturedAt: "2026-06-01T00:00:00Z", source: "invented data" };

  const places = [];
  const services = [];
  districts.forEach((district, d) => {
    for (let i = 0; i < 40; i += 1) {
      const kind = kinds[random(kinds.length)];
      const id = `place:${d}-${i}`;
      const group = i < 4 ? "centre" : `${quarters[i % 3]}/${i % 2 ? "east" : "west"}`;
      places.push({ id, kind, label: `${kind} ${i + 1}`, parentId: `district:${d}`, attributes: { group, visitors: 20 + random(400) } });
      for (const offer of offers.slice(0, 1 + random(3))) {
        services.push({ id: `service:${d}-${i}-${offer}`, kind: "service", label: `${offer} opening`, parentId: id });
      }
    }
  });

  const link = (list, prefix, source, target, kind, provenance, attributes) =>
    list.push({ id: `${prefix}:${list.length}`, source, target, kind, provenance, attributes });
  const between = [];
  for (let i = 0; i < 420; i += 1) {
    const from = random(places.length);
    // Three links in four stay in the district.
    const to = random(4) < 3 ? Math.floor(from / 40) * 40 + random(40) : random(places.length);
    if (from === to) continue;
    const [source, target] = [places[from].id, places[to].id];
    const minutes = 3 + random(25);
    link(between, "way", source, target, "footpath", survey, { minutes });
    // The register times the same way differently, and knows deliveries too.
    if (random(3) === 0) link(between, "way", source, target, "footpath", register, { minutes: minutes + random(4) });
    if (random(5) === 0) link(between, "way", source, target, "delivery", register, { perWeek: 1 + random(6) });
  }

  const roads = new Map();
  const home = new Map(places.map((place) => [place.id, place.parentId]));
  for (const { source, target } of between) {
    const [from, to] = [home.get(source), home.get(target)];
    if (from !== to) roads.set(`${from}>${to}`, { source: from, target: to, weight: (roads.get(`${from}>${to}`)?.weight ?? 0) + 1 });
  }
  const opening = [];
  services.forEach((service, i) => {
    const next = services[random(services.length)];
    if (i % 2 === 0 && next.id !== service.id) link(opening, "handover", service.id, next.id, "handover", survey);
  });

  const level = (id, label, nodes, edges) => ({ id, label, model: { id, nodes, edges } });
  return {
    id: "invented-city",
    provenance: { producer: "elili demo", source: "invented data" },
    levels: [
      level(
        "district",
        "Districts",
        districts.map((label, d) => ({ id: `district:${d}`, kind: "district", label, attributes: { places: 40 } })),
        [...roads].map(([key, road]) => ({ id: `road:${key}`, kind: "ways", ...road })),
      ),
      level("place", "Places", places, between),
      level("service", "Services", services, opening),
    ],
  };
}
