import test from "node:test";
import assert from "node:assert/strict";
import { planDeckEdges } from "#engine/deck-edges.js";
import { planParapets } from "#engine/deck-parapets.js";
import { planFlyovers } from "#engine/flyover-grade.js";
import { flyoverDetails } from "#engine/flyovers.js";
import { deckEdges, deckNormals, METRES, VERTICAL } from "#engine/walk-path.js";


const flat = () => 0;
const road = (points, more = {}) => {
  const p = points.map((q) => q.map((n) => n / METRES)),
    xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return {
    kind: "primary", w: 10, bridge: true, p, flow: { oneway: 1 },
    box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2], ...more,
  };
};
const deck = (points, y, more) => {
  const o = road(points, more);
  return Object.assign(o, { levels: o.p.map(() => y) });
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a}, not ${b}`);
/** Right and left reach of a deck at its first point, in metres. */
const reach = ({ sides }) => sides[0].map(([n]) => n);

test("both ways of a road share one line, with half of the median on each deck", () => {
  // Traffic keeps right: the way back runs on the left, 11 m away.
  const there = deck([[0, 0], [100, 0]], 0.1),
    back = deck([[100, -11], [0, -11]], 0.1);
  planDeckEdges([there, back], flat);
  near(reach(there)[0], 6.5);
  near(reach(there)[1], 5.5);
  near(reach(back)[1], 5.5);
  assert.deepEqual([there, back].map((r) => r.sides[0][1][2]), [true, true]);
  near(there.sides[0][1][1], 0.25);
  const edges = [there, back].map((r) => deckEdges(r, r.levels, deckNormals(r), 1)[0]);
  near(edges[0][3], edges[1][3]);
  // The barrier between them stays, though the other carriageway lies right behind it.
  const plan = planParapets([there, back].map((r) => ({ road: r, levels: r.levels, across: deckNormals(r) })), [there, back], flat);
  assert.deepEqual(plan, [[[[0, 1]], [[0, 1]]]].flatMap((s) => [[s], [s]]));
});

test("decks on another storey, far away or without a neighbour keep their own edges", () => {
  for (const other of [deck([[100, -11], [0, -11]], 0.2), deck([[100, -14], [0, -14]], 0.1), deck([[50, -60], [50, 60]], 0.1)]) {
    const own = deck([[0, 0], [100, 0]], 0.1);
    planDeckEdges([own, other], flat);
    assert.deepEqual(own.sides[0].map((s) => s.slice(0, 2)), [[6.5, 0.4], [6.5, 0.4]]);
  }
});

test("a slip road that comes in keeps the width of its lanes", () => {
  const main = deck([[0, 0], [100, 0]], 0.1),
    slip = deck([[0, 7], [100, 7]], 0.1, { w: 6 });
  planDeckEdges([main, slip], flat);
  near(reach(main)[0], 5);
  near(reach(slip)[1], 3);
  assert.equal(main.sides[0][0][2], false);
});

test("a deck begins as wide as its road and widens while its parapets rise", () => {
  const over = road([[-150, 0], [150, 0]]),
    below = road([[0, -60], [0, 60]], { bridge: false });
  planFlyovers({ roads: [over, below] }, flat);
  planDeckEdges([over, below], flat);
  near(reach(over)[0], 5.3);
  near(over.sides[Math.floor(over.p.length / 2)][0][0], 6.5);
  assert.equal(below.sides, undefined);
});

test("the lower one of both ways rises to the other, but keeps its foot on the ground", () => {
  // Only one of them passes over a street, the other ends short of it.
  const there = road([[-400, 0], [400, 0]]),
    back = road([[400, -11], [-60, -11]]),
    street = road([[-100, -60], [-100, 60]], { bridge: false, flow: undefined });
  planFlyovers({ roads: [there, back, street] }, flat);
  const at = (r, x) => {
    const i = r.p.findIndex(([u], k) => k && (r.p[k - 1][0] - x / METRES) * (u - x / METRES) <= 0),
      t = (x / METRES - r.p[i - 1][0]) / (r.p[i][0] - r.p[i - 1][0]);
    return (r.levels[i - 1] + (r.levels[i] - r.levels[i - 1]) * t) / VERTICAL;
  };
  assert.ok(at(there, 100) > 4, `${at(there, 100)}`);
  for (const x of [100, 200, 300]) assert.ok(Math.abs(at(there, x) - at(back, x)) < 0.2, `${x}: ${at(there, x)} and ${at(back, x)}`);
  assert.ok(at(back, -59.9) < 0.1);
  for (let i = 1; i < back.p.length; i++)
    assert.ok(Math.abs(back.levels[i] - back.levels[i - 1]) / Math.abs(back.p[i][0] - back.p[i - 1][0]) < 0.25, "it climbs no wall");
});

test("a median barrier carries no rail, and no girder shows in it", () => {
  const vertices = [];
  const batch = { index: [], push: (...v) => vertices.push(v) - 1 };
  const rails = (roads) => {
    vertices.length = 0;
    planDeckEdges(roads, flat);
    flyoverDetails({ roads, areas: [], streams: [], buildings: [] }, flat).add(batch, [{ road: roads[0], levels: roads[0].levels, rank: 0 }]);
    return new Set(vertices.filter(([, y]) => Math.abs(y - 0.3 - 0.0165) < 1e-9).map(([, , z]) => Math.sign(z)));
  };
  assert.deepEqual([...rails([deck([[0, 0], [100, 0]], 0.3)])].sort(), [-1, 1]);
  assert.deepEqual([...rails([deck([[0, 0], [100, 0]], 0.3), deck([[100, -11], [0, -11]], 0.3)])], [1]);
});
