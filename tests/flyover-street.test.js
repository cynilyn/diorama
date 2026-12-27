// What regional-streets.js paints on a flyover follows the planned height of its deck.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { createWalkPath, deckEdges, deckNormals, METRES } = await import("#engine/walk-path.js");

const flat = () => 0;
/** A deck along x that is steep, uneven and far from the arch of an unplanned one. */
const flyover = ([x, z]) => ({
  kind: "secondary", w: 12, bridge: true,
  p: [-150, -60, -20, 40, 150].map((s) => [x + s / METRES, z]),
  levels: [0.02, 0.1, 0.17, 0.12, 0.02],
});
function planned({ p, levels }, x) {
  const i = p.findIndex(([px], k) => k && (px >= x || k === p.length - 1));
  const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
  return levels[i - 1] + (levels[i] - levels[i - 1]) * t;
}

test("the street index takes the planned heights of a deck", () => {
  const road = flyover([0, 0]),
    index = createStreetIndex({ roads: [road] }, flat),
    line = index.segments(road);
  assert.deepEqual(
    line.map(({ deck }) => deck),
    road.levels.slice(1).map((y, i) => [road.levels[i], y]),
  );
  for (let x = -0.95; x < 1; x += 0.05) {
    const seg = line.find(({ a, b }) => a[0] <= x && x <= b[0]);
    assert(Math.abs(index.surface(seg, x, 0) - planned(road, x)) < 1e-9);
    assert(Math.abs(index.deckAt(line[0], x, 0) - planned(road, x)) < 1e-9);
  }
});

test("the street index leans with a deck that comes down on sloping ground", () => {
  const road = { ...flyover([0, 0]), banks: [0.2, 0.1, 0, 0, -0.3] },
    index = createStreetIndex({ roads: [road] }, flat),
    line = index.segments(road),
    half = 7.5 / METRES;
  const edges = deckEdges(road, road.levels, deckNormals(road), half);
  assert.ok(edges[0][4] > edges[0][5] && edges.at(-1)[4] < edges.at(-1)[5]);
  line.forEach((seg, k) => {
    for (const [i, x] of [[k, 1e-6], [k + 1, -1e-6]]) {
      const [rx, rz, lx, lz, right, left] = edges[i];
      assert(Math.abs(index.surface(seg, rx + x, rz) - right) < 1e-5);
      assert(Math.abs(index.surface(seg, lx + x, lz) - left) < 1e-5);
    }
  });
  // And so does a walker, on either side.
  const path = createWalkPath({ roads: [road], buildings: [] }, flat);
  for (const [z, k] of [[0.03, 1], [-0.03, -1]])
    assert(Math.abs(path.floorAt(-1 + 1e-6, z, 0.02) - (0.02 + k * 0.2 * 0.03)) < 1e-5);
});
