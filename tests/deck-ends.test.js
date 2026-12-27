// Where bridges meet the road, on made up roads and on the example town.
import test from "node:test";
import assert from "node:assert/strict";
import { above, atEdge, END, FLUSH, halfOf, landing, LIP, paveBridges, seatLowBridges, twists, walked } from "#engine/deck-ends.js";
import { pavementOf } from "#engine/road-metres.js";
import { ARCH, deckEdges, deckLevels, METRES, deckNormals, VERTICAL } from "#engine/walk-path.js";

const { loadRegion, regionGround } = await import("#engine/region.js");

const flat = () => 0;
const bridge = (points, more = {}) =>
  ({ kind: "secondary", w: 12, bridge: true, p: points.map((q) => q.map((n) => n / METRES)), ...more });
const seat = (roads, ground = flat, bounds) => {
  seatLowBridges(roads, roads, ground, bounds);
  return roads;
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const STEEP = 0.046 * 1.65 + ARCH * Math.PI; // the way up to the bridge, and its arch
const steepest = ({ p, seat: y }) =>
  Math.max(...p.slice(1).map((q, i) => Math.abs(y[i + 1] - y[i]) / Math.hypot(q[0] - p[i][0], q[1] - p[i][1])));

test("a low bridge rises from the road and is level over the water", () => {
  const [r] = seat([bridge([[-90, 0], [0, 0], [90, 0]])]);
  assert.equal(deckLevels(r, flat), r.seat);
  assert.equal(r.p.length, r.seat.length);
  close(r.seat[0], LIP);
  close(r.seat.at(-1), LIP);
  close(r.seat[r.p.findIndex(([x]) => x === 0)], END + 1.2 * ARCH);
  assert.ok(steepest(r) < STEEP, `${steepest(r)}`);
  // Its line and its ends stay, and a second call changes nothing.
  assert.ok(r.p.every(([, z]) => z === 0) && r.p[0][0] === -0.6 && r.p.at(-1)[0] === 0.6);
  const before = JSON.stringify(r);
  seat([r]);
  assert.equal(JSON.stringify(r), before);
});

test("a short bridge lies lower instead of climbing steeply, but above the ground", () => {
  for (const length of [14, 20, 30, 45]) {
    const [r] = seat([bridge([[0, 0], [length, 0]])]);
    assert.ok(steepest(r) < STEEP, `${length} m: ${steepest(r)}`);
    assert.ok(Math.max(...r.seat) >= 0.004 - 1e-9 && Math.max(...r.seat) < END);
  }
  // Land that rises between the ends never comes through.
  const hill = (x) => 0.018 * Math.max(0, 1 - Math.abs(x) / 0.1);
  const [r] = seat([bridge([[-30, 0], [0, 0], [30, 0]])], hill);
  r.p.forEach((q, i) => assert.ok(r.seat[i] > hill(...q), `${q}`));
});

test("only an end that nothing goes on from comes down", () => {
  const [a, b] = seat([bridge([[-90, 0], [0, 0]]), bridge([[0, 0], [90, 0]])]);
  close(a.seat[0], LIP);
  close(a.seat.at(-1), b.seat[0]);
  assert.ok(b.seat[0] > 0.01, "no dip at the joint");
  close(b.seat.at(-1), LIP);
  // The map ends here, but not the bridge.
  const bounds = [-90 / METRES, 9, -9, 9];
  assert.deepEqual([[-0.6, 0], [0, 0], [0, 9]].map((q) => atEdge(bounds, q)), [true, false, true]);
  assert.equal(atEdge(undefined, [0, 0]), false);
  const [cut] = seat([bridge([[-90, 0], [90, 0]])], flat, bounds);
  assert.ok(cut.seat[0] > 0.01);
  close(cut.seat.at(-1), LIP);
});

test("a deck begins with the lean of the land, and stays above every fold of it", () => {
  const slope = (x, z) => z * 0.05,
    p = [[0, 0], [1, 0]]; // south is on the right
  const on = (ground, a = p[0], b = p[1]) => Object.values(landing(ground, a, b, 12));
  const same = (list, bank, gap) => [bank, gap].forEach((n, i) => close(list[i], n));
  same(on(slope), 0.05, LIP);
  same(on(slope, p[1], p[0]), -0.05, LIP);
  same(on(flat), 0, LIP);
  const half = 7.5 / METRES;
  same(on((x, z) => Math.max(0, z) * 0.1), 0.05, (0.05 * half) / 1 + LIP); // a fold in the middle
  same(on((x, z) => -Math.abs(z) * 9), 0, LIP);
  same(on((x, z) => Math.abs(z) * 9), 0, END); // no more than before
  close(above(slope, [0, 0], 0, 1, half, 0), 0.05 * half + FLUSH);
  close(above(slope, [0, 0], 0, 1, half, 0.05), FLUSH);
  assert.equal(halfOf({ w: 12 }), half);
  assert.deepEqual([0, 0.03, -0.03, 0.3].map((bank) => twists(bank, 0.05)), [0, 1, 1, 8]);
});

test("a low bridge on a slope leans with it at both ends and is level between them", () => {
  // The second slope turns over right behind the ends, while the deck still leans the other way.
  for (const way of [1, -1])
  for (const turns of [false, true]) {
    const slope = (x, z) => z * 0.1 * way * (turns && Math.abs(x) < 0.55 ? -1 : 1),
      [r] = seat([bridge([[-90, 0], [90, 0]])], slope),
      last = r.p.length - 1;
    assert.equal(r.banks.length, r.p.length);
    close(r.banks[0], 0.1 * way);
    close(r.banks[last], 0.1 * way);
    assert.equal(r.banks[r.p.findIndex(([x]) => x > -0.32)], 0);
    close(r.seat[0], LIP);
    r.p.forEach(([x, z], i) => {
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const off = k * halfOf(r);
        assert.ok(r.seat[i] + r.banks[i] * off >= slope(x, z + off) + (i && i < last ? FLUSH * 0.4 : LIP) - 1e-9, `${x} ${k}`);
      }
      // Between two points the two triangles of the deck stay close to the paint on it.
      if (i) assert.ok(twists(r.banks[i] - r.banks[i - 1], halfOf(r)) < 2);
    });
  }
});

test("people walk across streets, but not across expressways, slip roads and tracks", () => {
  assert.deepEqual(["secondary", "residential", "motorway", "trunk", "rail"].map((kind) => walked({ kind, w: 12 })),
    [true, true, false, false, false]);
});

test("every deck that ends on the ground begins at the road", async (t) => {
  const { roads } = loadRegion(),
    { default: { bounds } } = await import("#town/region.json");
  const key = (q) => q.map((n) => Math.round(n * 1000)).join();
  const ends = roads.filter((r) => !r.sunk && !["path", "rail", "runway"].includes(r.kind)).flatMap((road) => {
    const levels = deckLevels(road, regionGround);
    return levels ? [0, -1].map((i) => ({ road, i, y: levels.at(i), q: road.p.at(i), next: road.p.at(i ? -2 : 1) })) : [];
  });
  const count = new Map();
  for (const { q } of ends) count.set(key(q), (count.get(key(q)) ?? 0) + 1);
  const landing = ends.filter(({ road, i, q }) =>
    (road.free ? road.free.at(i) : count.get(key(q)) === 1) && !atEdge(bounds, q));
  // What the deck, as it is drawn, stands above the ground at both of its edges and in the middle.
  const steps = landing.map(({ road, i, y, q }) => {
    const [rx, rz, lx, lz, right, left] = deckEdges(road, deckLevels(road, regionGround), deckNormals(road), halfOf(road)).at(i);
    return [[left, lx, lz], [y, ...q], [right, rx, rz]].map(([h, ...at]) => (h - regionGround(...at)) / VERTICAL);
  });
  const most = steps.map((s) => Math.max(...s)).sort((a, b) => b - a);
  t.diagnostic(`${landing.length} ends, up to ${most[0].toFixed(2)} m above the road, ${most.filter((n) => n > 0.2).length} over 0.2 m`);
  assert.ok(landing.length > 1);
  // The ground bends only where two of its triangles meet. Level ones stood up to 5 m high.
  assert.ok(most[0] < 1.1, `${most[0]}`);
  assert.ok(most.filter((n) => n > 0.2).length < landing.length * 0.08);
  for (const s of steps) assert.ok(Math.min(...s) > 0, `${s}`);
});

test("the pavements of a street go on over its bridges, but not those of tracks, slip roads and lanes", () => {
  const over = (more) => ({ kind: "tertiary", w: 9, bridge: true, p: [[0, 0], [0.2, 0]], ...more }),
    before = { kind: "tertiary", w: 9, p: [[-1, 0], [0, 0]] },
    aside = { kind: "tertiary", w: 9, p: [[-1, 1], [0, 1]] },
    [street, tracks, slip, lane] = [over(), over({ kind: "rail" }), over({ w: 7 }), over({ kind: "service", w: 7.2 })];
  paveBridges([street, tracks, slip, lane], [before, aside, street, tracks, slip, lane]);
  assert.deepEqual([tracks, slip, lane, before, aside].map(({ walks }) => walks), Array(5).fill(undefined));
  // The parapet of 0.4 m stands behind them.
  assert.ok(Math.abs(halfOf(street) * METRES - (4.5 + pavementOf(street) + 0.4)) < 1e-9);
  assert.deepEqual(before.on, [[0, 0]]);
  assert.equal(aside.on, undefined);
});

test("the end of a deck has the shape of the ground before it, over its whole width", async () => {
  const { createStreetIndex } = await import("#engine/regional-streets.js"),
    map = loadRegion(),
    index = createStreetIndex(map, regionGround);
  let ends = 0;
  for (const road of map.roads.filter((o) => o.warp)) {
    const line = index.segments(road),
      normals = deckNormals(road);
    for (const [seg, i] of [[line[0], 0], [line.at(-1), road.p.length - 1]]) {
      const [x, z] = road.p[i],
        [nx, nz] = normals[i];
      // Only where it comes down to a road, not at the edge of the map.
      if (Math.abs(road.seat[i] - regionGround(x, z)) > 0.004) continue;
      ends++;
      for (let k = -6; k <= 6; k++) {
        const t = (halfOf(road) * k) / 6.001,
          at = [x + nx * t, z + nz * t],
          off = (index.surface(seg, ...at) - regionGround(...at)) / VERTICAL;
        assert.ok(off > -0.03 && off < 0.06, `${off.toFixed(3)} m between deck and road at ${at.map((n) => (n * METRES).toFixed(1))}`);
      }
    }
  }
  assert.ok(ends >= 4, `${ends} ends`);
});

test("the bridge of a railway has no hump, and no bank comes through its bed", () => {
  const hill = (x) => 0.006 * Math.max(0, 1 - Math.abs(Math.abs(x) - 0.12) / 0.05) - (Math.abs(x) < 0.07 ? 0.03 : 0); // half a metre of bank on both sides of the water
  for (const [ground, most] of [[flat, 0.005], [hill, 0.011]]) {
    const [r] = seat([bridge([[-30, 0], [0, 0], [30, 0]], { kind: "rail", w: 10 })], ground);
    assert.ok(Math.max(...r.seat) <= most, `${Math.max(...r.seat)}`);
    for (let i = 1; i < r.p.length; i++)
      for (let k = 0; k <= 10; k++) {
        const x = r.p[i - 1][0] + ((r.p[i][0] - r.p[i - 1][0]) * k) / 10,
          y = r.seat[i - 1] + ((r.seat[i] - r.seat[i - 1]) * k) / 10;
        assert.ok(y > ground(x) - 1e-9, `the bank at ${x}`);
      }
  }
});
