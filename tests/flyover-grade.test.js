// Heights of flyovers, on made up roads and on the example town.
import test from "node:test";
import assert from "node:assert/strict";
import { END, halfOf, LIP, twists } from "#engine/deck-ends.js";
import { addApproaches, CLEARANCE, DECK_DEPTH, indexDecks, layFlat, planFlyovers, STEEPEST } from "#engine/flyover-grade.js";
import { createWalkPath, deckLevels, deckNormals, METRES, VERTICAL } from "#engine/walk-path.js";

const flat = () => 0;
const road = (points, more = {}) => {
  const p = points.map((q) => q.map((n) => n / METRES)),
    xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return {
    kind: "secondary", w: 12, bridge: false, p,
    box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2],
    ...more,
  };
};
const bridge = (points, more) => road(points, { bridge: true, ...more });
const plan = (roads, { ground = flat, streams = [], fixed } = {}) => {
  planFlyovers({ roads, streams }, ground, fixed);
  return roads;
};
/** Height of a planned deck at the point of it closest to x, z in units, and its distance. */
function heightAt({ p, levels }, x, z) {
  let best = { d: Infinity };
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1],
      dx = p[i][0] - ax,
      dz = p[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))),
      d = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (d < best.d) best = { d, y: levels[i - 1] + (levels[i] - levels[i - 1]) * t };
  }
  return best.y;
}
const steepest = ({ p, levels }) =>
  Math.max(...levels.slice(1).map((y, i) =>
    Math.abs(y - levels[i]) / Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])));
const FREE = CLEARANCE * VERTICAL + DECK_DEPTH;

test("a deck mapped by two points climbs clear above the road below", () => {
  const [over, below] = plan([bridge([[-150, 0], [150, 0]]), road([[0, -90], [0, 90]])]);
  assert.ok(over.p.length > 2, "it bends between its ends");
  assert.deepEqual([over.p[0], over.p.at(-1)], [[-1, 0], [1, 0]]);
  assert.equal(over.levels.length, over.p.length);
  assert.equal(over.solid.length, over.p.length - 1);
  assert.equal(deckLevels(over, flat), over.levels);
  for (const x of [-6, 0, 6]) assert.ok(heightAt(over, x / METRES, 0) >= FREE - 0.002);
  for (const y of [over.levels[0], over.levels.at(-1)])
    assert.ok(Math.abs(y - LIP) < 1e-9, "the ends lie flush with the road");
  assert.deepEqual(over.free, [true, true]);
  // The ends come down by the height at which the climb begins, over 0.24 units.
  assert.ok(steepest(over) <= STEEPEST + (END - LIP) / 0.24 + 1e-6);
  assert.ok(!below.levels && below.p.length === 2, "the road below stays as it was");
});

test("a bridge over nothing but a tunnel is a street on the ground", () => {
  const below = { kind: "trunk", w: 14, p: [[0, -200], [0, 200]].map((q) => q.map((n) => n / METRES)) },
    pieces = () => [bridge([[-60, 0], [-20, 0]]), bridge([[-20, 0], [60, 0]])];
  const came = (more = [], { streams = [], wet } = {}) => {
    const roads = pieces(),
      count = layFlat({ roads: [...roads, ...more], streams }, [below], wet && new Set([roads[wet]]));
    assert.equal(count, roads.filter((r) => !r.bridge).length);
    return count;
  };
  assert.equal(came(), 2);
  assert.equal(came([road([[10, -40], [10, 40]], { kind: "path", w: 2 })]), 2, "a footpath crosses it at street level");
  // Both pieces of a deck that has something to cross stay, and so do those that cross no tunnel.
  assert.equal(came([road([[30, -90], [30, 90]])]), 0);
  assert.equal(came([], { streams: [road([[30, -90], [30, 90]])] }), 0);
  assert.equal(came([], { wet: 1 }), 0);
  const lone = [bridge([[40, 0], [90, 0]])];
  assert.equal(layFlat({ roads: lone, streams: [] }, [below]), 0);
  assert.ok(lone[0].bridge);
});

test("a short span climbs as far as its grade allows", () => {
  const [over] = plan([bridge([[-30, 0], [30, 0]]), road([[0, -90], [0, 90]])]);
  const top = Math.max(...over.levels);
  assert.ok(top > 0.03 && top < FREE);
  assert.ok(steepest(over) <= STEEPEST + (END - LIP) / 0.16 + 1e-6); // up to the road below
});

test("a short bridge of a larger street climbs on its approaches, up to the next junction", () => {
  const make = (kind, more = []) => plan([
    bridge([[-30, 0], [30, 0]], { kind }),
    road([[0, -90], [0, 90]]),
    road([[-30, 0], [-250, 0]], { kind }), // drawn away from the bridge
    road([[250, 0], [30, 0]], { kind }), // and towards it
    ...more,
  ]);
  const roads = make("secondary"),
    decks = roads.filter((r) => r.levels);
  assert.equal(decks.length, 3);
  assert.ok(heightAt(roads[0], 0, 0) >= FREE - 0.003, `${heightAt(roads[0], 0, 0)}`);
  for (const r of decks) assert.ok(steepest(r) <= STEEPEST + (END - LIP) / 0.24 + 1e-6);
  // Nothing of the street is lost, and both ends are flush with the rest of it.
  const length = roads.filter((r) => r !== roads[1]).reduce((sum, { p }) =>
    sum + p.slice(1).reduce((l, q, i) => l + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0), 0);
  assert.ok(Math.abs(length * METRES - 500) < 1e-6);
  const free = decks.flatMap((r) => [0, r.p.length - 1].filter((_, k) => r.free[k]).map((i) => r.levels[i]));
  assert.equal(free.length, 2);
  for (const y of free) assert.ok(Math.abs(y - LIP) < 1e-9);

  // A footpath 60 m before the bridge is still crossed on the ground.
  const near = make("secondary", [road([[-90, -50], [-90, 50]], { kind: "path", w: 2 })]);
  const west = Math.min(...near.filter((r) => r.levels).flatMap((r) => r.p.map(([x]) => x))) * METRES;
  assert.ok(west >= -75.01 && west < -60, `${west}`);
  assert.equal(make("residential").filter((r) => r.levels).length, 1, "small streets stay");
});

test("a railway does not climb into a flyover above its track", () => {
  const make = (...more) => {
    const roads = [
      bridge([[-10, 0], [10, 0]], { kind: "rail", w: 5 }), road([[0, -90], [0, 90]]),
      road([[-600, 0], [-10, 0]], { kind: "rail", w: 5 }), road([[10, 0], [600, 0]], { kind: "rail", w: 5 }), ...more];
    addApproaches({ roads, streams: [] }, roads.slice(0, 1));
    const tracks = roads.filter((r) => r.kind === "rail" && r.bridge);
    return [Math.min, Math.max].map((most) => most(...tracks.flatMap(({ p }) => p.map(([x]) => x))) * METRES);
  };
  const [west, east] = make();
  assert.ok(west < -60 && east > 60, `${west} to ${east}`);
  const [free, held] = make(bridge([[50, -200], [50, 200]]));
  assert.ok(free === west && held > 10 && held < 50 - 6, `${free} to ${held}`);
});

test("a deck that ends right at a point of its road leaves the rest of the road whole", () => {
  const make = (points) =>
    plan([
      bridge([[-10, 0], [10, 0]]),
      road([[0, -50], [0, 50]]),
      road([[-250, 0], [-10, 0]]),
      road([[10, 0], ...points, [250, 0]]),
    ]);
  const east = (roads) => roads.filter(({ p }) => p[0][0] + p.at(-1)[0] > 0.2);
  const end = Math.max(...east(make([])).filter((r) => r.levels).flatMap(({ p }) => p.map(([x]) => x))) * METRES;
  assert.ok(end > 11 && end < 249, `${end}`);
  for (const off of [-1e-3, -1e-9, 0, 1e-9, 1e-3]) {
    const parts = east(make([[end + off, 0]]));
    assert.equal(parts.length, 2);
    for (const { p } of parts) assert.ok(p.length > 1, `One point is left with ${off}`);
    const [ground] = parts.filter((r) => !r.levels);
    assert.ok(Math.abs(Math.min(...ground.p.map(([x]) => x)) * METRES - end) < 0.02);
  }
});

test("only free ends come down, and none sinks into a slope across it", () => {
  const over = (wet, bounds, more) => {
    const r = bridge([[-150, 0], [150, 0]], more);
    planFlyovers({ roads: [r], streams: [], bounds }, flat, [], new Set(wet ? [r] : []));
    return r;
  };
  for (const wet of [false, true])
    for (const y of [0, -1].map((i) => over(wet).levels.at(i))) assert.ok(Math.abs(y - LIP) < 1e-9);
  // The map ends on the way across: the deck goes on out there.
  const cut = over(true, [-1, 9, -9, 9]);
  assert.ok(Math.abs(cut.levels[0] - END) < 1e-9 && Math.abs(cut.levels.at(-1) - LIP) < 1e-9);
  assert.deepEqual([cut.free, cut.rims[0]], [[true, true], 1]);
  // Parapets rise from the road, but beside people they begin with a post.
  assert.deepEqual([0, -1].map((i) => over(false).rims.at(i)), [0, 0]);
  assert.ok(over(false).rims.includes(1));
  assert.ok(over(true).rims.every((n) => n === 1));
  assert.equal(over(true, undefined, { kind: "motorway" }).rims[0], 0);
  const lean = 0.3,
    slope = (x, z) => z * lean,
    [tilted] = plan([bridge([[-150, 0], [150, 0]])], { ground: slope });
  // It leans with the land where it begins, seen from either end, and is level further on.
  assert.ok(Math.abs(tilted.levels[0] - LIP) < 1e-9 && Math.abs(tilted.levels.at(-1) - LIP) < 1e-9);
  assert.ok([0, -1].every((i) => Math.abs(tilted.banks.at(i) - lean) < 1e-9));
  assert.equal(tilted.banks[tilted.p.findIndex(([x]) => x >= 0)], 0);
  const [turned] = plan([bridge([[150, 0], [-150, 0]])], { ground: slope });
  assert.ok([0, -1].every((i) => Math.abs(turned.banks.at(i) + lean) < 1e-9));
  // Two pieces of one bridge, the first of them drawn against the way of the other.
  const pair = plan([bridge([[0, 0], [-150, 0]]), bridge([[0, 0], [150, 0]])], { ground: slope });
  assert.ok(Math.abs(pair[0].banks.at(-1) + lean) < 1e-9 && Math.abs(pair[1].banks.at(-1) - lean) < 1e-9);
  // On a slope that turns over, the deck keeps above both sides of it.
  const rolling = (x, z) => slope(x, z) * (x < -0.95 ? 1 : -1),
    [twisted] = plan([bridge([[-150, 0], [150, 0]])], { ground: rolling });
  for (const r of [tilted, turned, ...pair, twisted])
    r.p.forEach(([x, z], i) => {
      if (i) assert.ok(twists(r.banks[i] - r.banks[i - 1], halfOf(r)) < 2, "the paint stays above it");
      const [, side] = deckNormals(r)[i];
      for (const off of [-7.5, 0, 7.5].map((m) => m / METRES))
        assert.ok(r.levels[i] + r.banks[i] * off >= (r === twisted ? rolling : slope)(x, z + side * off) + LIP - 1e-9, `${x} ${off}`);
    });
  // Drawn the other way round, the pieces still know which end is free.
  const [a, b] = plan([bridge([[0, 0], [-150, 0]]), bridge([[0, 0], [150, 0]])]);
  assert.deepEqual([a.free, b.free], [[false, true], [false, true]]);
});

test("the index of decks finds every crown that reaches one", () => {
  const hit = indexDecks([bridge([[-150, 0], [0, 0], [100, 100]])]),
    edge = 7.5 / METRES;
  assert.ok(hit(-0.5, 0) && hit(0.3, 0.3));
  assert.ok(hit(-0.5, edge + 0.03, 0.035) && !hit(-0.5, edge + 0.04, 0.035));
  assert.ok(hit(-0.5, -edge - 0.2, 0.21) && !hit(-0.5, -edge - 0.2, 0.19));
  assert.ok(!hit(40, 40, 0.2) && !indexDecks([])(0, 0, 0.2));
});

test("pieces that continue each other climb once, whichever way they are drawn", () => {
  const [a, b, c] = plan([
    bridge([[-150, 0], [-40, 0]]),
    bridge([[40, 0], [-40, 0]]),
    bridge([[40, 0], [150, 0]]),
    road([[0, -90], [0, 90]]),
  ]);
  assert.ok(Math.abs(a.levels.at(-1) - b.levels.at(-1)) < 1e-9);
  assert.ok(Math.abs(b.levels[0] - c.levels[0]) < 1e-9);
  assert.ok(a.levels.at(-1) > 0.06, "no dip at the joint");
  assert.ok(heightAt(b, 0, 0) >= FREE - 0.002);
});

test("a slip road leaves a deck at its height, and decks pass above each other", () => {
  const [main, slip, high] = plan([
    bridge([[-200, 0], [0, 0], [200, 0]]),
    bridge([[0, 0], [100, 60], [180, 140]], { w: 7 }),
    bridge([[-100, -300], [-100, 300]]),
    road([[-60, -90], [-60, 90]]),
  ]);
  assert.ok(Math.abs(slip.levels[0] - heightAt(main, 0, 0)) < 1e-9);
  const [x, z] = [-100 / METRES, 0];
  assert.ok(heightAt(high, x, z) - heightAt(main, x, z) >= FREE - 0.003);
});

test("a deck that leaves another near its foot leans as that one does there", () => {
  const slope = (x, z) => z * 0.1,
    [main, slip] = plan([
      bridge([[-150, 0], [-141, 0], [150, 0]]),
      bridge([[-141, 0], [-60, 9], [60, 60]], { w: 7 }),
    ], { ground: slope });
  const i = main.p.findIndex(([x]) => Math.abs(x + 141 / METRES) < 1e-9);
  assert.ok(main.banks[i] > 0.04 && main.banks[i] < 0.1, `${main.banks[i]}`);
  assert.ok(Math.abs(slip.levels[0] - main.levels[i]) < 1e-9, "no step");
  assert.ok(Math.abs(slip.banks[0] - main.banks[i]) < 0.001, `${slip.banks[0]}`);
});

test("abutments stand at the ends only, and never on a road or stream", () => {
  const stream = { ...road([[-138, -90], [-138, 90]]), kind: undefined, w: 3 };
  const [over] = plan([bridge([[-150, 0], [150, 0]]), road([[0, -90], [0, 90]])], { streams: [stream] });
  const walls = over.solid.flatMap((on, i) => (on ? [[over.p[i][0], over.p[i + 1][0]]] : []));
  assert.ok(walls.length);
  for (const [from, to] of walls) {
    assert.ok(Math.max(Math.abs(from), Math.abs(to)) * METRES > 120);
    assert.ok(to * METRES < -139 || from * METRES > 100, "clear of the stream");
  }
});

test("fixed decks stay, and a walker crosses a flyover", () => {
  const kept = bridge([[-60, 40], [60, 40]]),
    levels = deckLevels(kept, flat);
  plan([kept], { fixed: [{ road: kept, levels }] });
  assert.ok(!kept.levels && kept.p.length === 2);
  const roads = plan([
    road([[-300, 0], [-150, 0]]),
    bridge([[-150, 0], [150, 0]]),
    road([[150, 0], [300, 0]]),
    road([[0, -90], [0, 90]]),
  ]);
  const path = createWalkPath({ roads, buildings: [] }, flat, { crossings: [] });
  const top = path.move({ x: -1.5, z: 0, floor: 0 }, 1.5, 0);
  assert.ok(top.floor > 0.08, "over the road");
  assert.equal(path.move(top, 1.5, 0).floor, 0);
  assert.equal(path.move({ x: 0, z: -0.5, floor: 0 }, 0, 1).floor, 0, "and another one below");
});

