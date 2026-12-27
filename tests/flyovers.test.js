import test from "node:test";
import assert from "node:assert/strict";
import { flyoverDetails, landFlyovers } from "#engine/flyovers.js";
import { deckLevels, METRES } from "#engine/walk-path.js";

const metres = (points) => points.map((q) => q.map((n) => n / METRES));
const boxed = (o, p) => {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return { ...o, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const road = (points, more = {}) => {
  const p = metres(points);
  return boxed({ kind: "motorway", w: 16, bridge: true, p, ...more }, p);
};
const mapOf = (roads, more = {}) => ({ roads, areas: [], streams: [], buildings: [], ...more });
const straight = [[-90, 0], [-45, 0], [0, 0], [45, 0], [90, 0]];
// A cutting below the overpass, so that the tests do not depend on how decks arch.
const valley = (x) => (Math.abs(x) * METRES < 80 ? -0.12 : 0);

class Batch {
  vertices = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind) {
    return this.vertices.push({ x, y, z, n: [nx, ny, nz], c, kind }) - 1;
  }
}
function build(map, { ground = valley, compact = false } = {}) {
  const batch = new Batch(),
    count = flyoverDetails(map, ground, compact).add(batch);
  return { ...batch, count };
}

test("only drawn bridges over land get details", () => {
  const over = (r, more) => landFlyovers(mapOf([r], more), valley).length;
  assert.equal(over(road(straight)), 1);
  assert.equal(over(road(straight, { bridge: false })), 0);
  assert.equal(over(road(straight, { kind: "rail", w: 7 })), 1);
  assert.equal(over(road(straight, { kind: "path", w: 7 })), 0);
  const ring = metres([[-30, -90], [30, -90], [30, 90], [-30, 90]]);
  assert.equal(over(road(straight), { areas: [boxed({ kind: "water", rings: [ring] }, ring)] }), 0);
});

test("rails, girders and end walls lean with the ends of a deck", () => {
  const p = [[-90, 0], [-60, 0], [60, 0], [90, 0]],
    levels = [0.0015, 0.05, 0.05, 0.0015],
    banks = [0.1, 0, 0, -0.2];
  for (const compact of [false, true]) {
    const [level, leaning] = [{}, { banks }].map((more) => build(mapOf([road(p, { levels, ...more })]), { compact }).vertices);
    assert.equal(leaning.length, level.length);
    let moved = 0;
    level.forEach(({ x, y, z }, i) => {
      const s = Math.max(0, (Math.abs(x) * METRES - 60) / 30),
        bank = x < 0 ? 0.1 * s : -0.2 * s,
        rise = leaning[i].y - y;
      if (rise) moved++;
      // Feet stand on the ground, and piers keep their level heads below the lower edge.
      const deck = y > 0.05 - 0.0485 * s - 0.012;
      if (deck && y > 0) assert.ok(Math.abs(rise - bank * z) < 0.0006, `${x * METRES}, ${z * METRES}, ${y}: ${rise}, not ${bank * z}`);
    });
    assert.ok(moved > 20, `${moved}`);
  }
});

test("every triangle faces the way its normals point", () => {
  const bent = road([[-90, -20], [-20, 0], [40, 5], [90, 40]]);
  for (const compact of [false, true]) {
    const { vertices, index, count } = build(mapOf([bent]), { compact });
    assert.ok(count.piers.length);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => vertices[k]);
      const u = [b.x - a.x, b.y - a.y, b.z - a.z],
        v = [c.x - a.x, c.y - a.y, c.z - a.z];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      assert.ok([a, b, c].reduce((sum, q) => sum + q.n.reduce((t, m, k) => t + m * n[k], 0), 0) > 0, `triangle ${i / 3}`);
    }
    assert.ok(vertices.every(({ n }) => Math.abs(Math.hypot(...n) - 1) < 1e-3));
  }
});

test("wide decks stand on two columns, slip roads on one, all below the girders", () => {
  for (const [w, columns] of [[16, 2], [7, 1]]) {
    const r = road(straight, { w }),
      { count, vertices } = build(mapOf([r]));
    assert.ok(count.piers.length >= 4);
    for (const pier of count.piers) {
      assert.equal(pier.columns.length, columns);
      assert.ok(pier.top < pier.y - 0.03 && pier.low > valley(pier.x));
    }
    assert.ok(vertices.some((q) => q.y < -0.12), "columns reach into the ground");
    // The carriageway stays free, up to where walkers may go.
    const levels = deckLevels(r, valley);
    const deck = (x) => {
      const i = Math.max(1, r.p.findIndex(([px]) => px >= x - 1e-9)),
        [a, b] = [r.p[i - 1][0], r.p[i][0]];
      return levels[i - 1] + ((levels[i] - levels[i - 1]) * (x - a)) / (b - a);
    };
    const above = vertices.filter((q) => q.y > deck(q.x) + 1e-6);
    assert.ok(above.length);
    assert.ok(above.every((q) => Math.abs(q.z) * METRES > w / 2 + 0.8));
  }
});

test("piers move away from roads, tracks, streams and buildings, or are left out", () => {
  const free = build(mapOf([road(straight)])).count.piers,
    x = free[2].x * METRES;
  const line = [[x, -80], [x, 80]],
    block = metres([[x - 2, -20], [x + 2, -20], [x + 2, 20], [x - 2, 20]]);
  const cases = {
    road: mapOf([road(straight), road(line, { kind: "minor", w: 6, bridge: false })]),
    rail: mapOf([road(straight), road(line, { kind: "rail", w: 5, bridge: false })]),
    drain: mapOf([road(straight)], { streams: [road(line, { w: 3 })] }),
    building: mapOf([road(straight)], { buildings: [boxed({ h: 5, p: block }, block)] }),
  };
  for (const [name, map] of Object.entries(cases)) {
    const { piers } = build(map).count;
    assert.ok(piers.length >= 3, name);
    assert.ok(piers.every((q) => Math.abs(q.x * METRES - x) > 2.8), name);
  }
});

test("both ways of a motorway stand on piers, though their decks touch", () => {
  const levels = (y) => straight.map(() => y);
  // As mapped: 13 m apart and 16 m wide, one of them a little lower.
  const [a, b] = [road(straight, { levels: levels(0) }), road(straight.map(([x]) => [x, 13]), { levels: levels(-0.01) })];
  const { piers } = build(mapOf([a, b])).count;
  for (const r of [a, b]) assert.ok(piers.filter((q) => q.road === r).length >= 3, "one deck floats");
  // Where the columns below the deck find room, there is no beam to others beside it.
  for (const { road: { p: [[, z]] }, columns } of piers)
    assert.ok(columns.every((q) => Math.abs(q[1] - z) * METRES < 8), "a column stands beside its deck");
  // A pier that begins above the surface of the lower deck would pierce it.
  const low = road(straight.map(([x]) => [x, 13]), { levels: levels(-0.03) });
  for (const pier of build(mapOf([a, low])).count.piers.filter((q) => q.road === a))
    assert.ok(pier.columns.every(([, z]) => 13 - z * METRES > 8 + pier.radius));
});

test("across a yard columns stand beside the deck, with a beam between them", () => {
  const tracks = [-10, -5, 0, 5, 10].map((x) => road([[x, -90], [x, 90]], { kind: "rail", w: 5, bridge: false })),
    along = [-6, 0, 6].map((z) => road([[-90, z], [90, z]], { kind: "rail", w: 5, bridge: false })),
    deck = road(straight, { w: 7 });
  const open = build(mapOf([deck])).count.piers;
  assert.ok(open.every((q) => q.columns.length === 1));
  const { count: { piers }, vertices, index } = build(mapOf([deck, ...tracks, ...along]));
  const wide = piers.filter((q) => q.columns.length === 2);
  assert.ok(wide.length >= 2);
  for (const { columns } of wide)
    assert.ok(columns.every(([, z]) => Math.abs(z) * METRES > 6 + 2.5 + 2), "a column stands on a track");
  // The beam is not hidden by the deck, and so needs a top.
  const top = [];
  for (let i = 0; i < index.length; i += 3) {
    const three = index.slice(i, i + 3).map((k) => vertices[k]);
    if (three.every(({ n, z }) => n[1] > 0.9 && Math.abs(z) * METRES > 9)) top.push(three);
  }
  assert.ok(top.length >= 2 * wide.length);
  // The more tracks there are, the longer the beam.
  const broad = [-8, -4, 0, 4, 8].map((z) => road([[-90, z], [90, z]], { kind: "rail", w: 5, bridge: false })),
    far = build(mapOf([deck, ...broad])).count.piers;
  assert.ok(far.length && far.every(({ columns }) => columns.every(([, z]) => Math.abs(z) * METRES > 8 + 2.5)));
});

test("planned decks have slim girders, and no piers inside an abutment", () => {
  const levels = [0.02, 0.05, 0.12, 0.05, 0.02],
    r = road(straight, { levels, solid: [true, false, false, true] });
  const { count, vertices } = build(mapOf([r]), { ground: () => 0 });
  assert.ok(count.piers.length);
  for (const { x, y, top } of count.piers) {
    assert.ok(x * METRES > -43 && x * METRES < 43);
    assert.ok(y - top < 0.016);
  }
  // addBridges() draws the fronts of abutments; a second wall there would flicker.
  for (const x of [-45, 45])
    assert.ok(!vertices.some((q) => Math.abs(q.x * METRES - x) < 1e-6 && Math.abs(q.n[0]) > 0.9));
});

test("another deck passing below keeps its headroom", () => {
  const upper = road(straight),
    lower = road([[0, -60], [0, 60]], { w: 7 });
  const ground = (x, z) => (Math.abs(z) * METRES > 40 || Math.abs(x) * METRES > 80 ? 0 : -0.12);
  const { piers } = build(mapOf([upper, lower]), { ground }).count;
  const own = piers.filter((q) => q.road === upper);
  assert.ok(own.length && own.every((q) => Math.max(...deckLevels(lower, ground)) < q.y - 0.004));
  for (const pier of own)
    for (const q of pier.columns)
      assert.ok(Math.abs(q[0]) * METRES > 3.5 + 1.5 + pier.radius);
});

test("decks that continue each other have no wall between them", () => {
  const { vertices } = build(mapOf([road([[-90, 0], [0, 0]]), road([[0, 0], [90, 0]])]));
  assert.ok(!vertices.some((q) => Math.abs(q.x) < 1e-9 && Math.abs(q.n[0]) > 0.9));
});
