// Homes on columns: which ones they are, what stands below them, and that one looks through for real.
import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { outlineHash } from "#engine/outline-hash.js";
import { planRetailDriveways } from "#engine/retail-driveways.js";
import { alleyKind } from "#engine/alley-detail.js";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { gap } from "#maker/geometry.mjs";
import { example, names, plain } from "./examples.mjs";

const context = new Proxy({}, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
const { createFacades } = await import("#engine/region-facades.js"),
  { applyStilts, createStilts } = await import("#engine/stilts.js"),
  { homePlots } = await import("#engine/home-plots.js"),
  { familyOf, FAMILY } = await import("#engine/building-types.js");

const UNIT = 150,
  METRE = 1.65 / UNIT,
  PRECISION = 10000;
/** A house whose first wall, `wide` metres long, looks north, turned by `angle`. */
function house([wide, deep], { angle = 0, x = 0, z = 0, h = 13, notch = 0 } = {}) {
  const ring = notch ? [[0, 0], [wide, 0], [wide, deep], [wide / 2, deep], [wide / 2, deep - notch], [0, deep - notch]] : [[0, 0], [wide, 0], [wide, deep], [0, deep]],
    p = ring.map(([s, o]) => [(x + s * Math.cos(angle) - o * Math.sin(angle)) / UNIT, (z + s * Math.sin(angle) + o * Math.cos(angle)) / UNIT]),
    [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return { p, h, type: 0, stilts: true, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
}
test("pipes and outdoor units hang on the rooms, not in the air below them", () => {
  const buildings = [0, 1, 2, 3, 4, 5].map((i) => ({ ...house([14, 11], { x: i * 40 }), box: [(i * 40) / UNIT, (i * 40 + 14) / UNIT, 0, 11 / UNIT] })),
    facades = createFacades({ ground: () => 0, unit: UNIT, vertical: METRE }),
    stilts = createStilts({ ground: () => 0, unit: UNIT, vertical: METRE, seat: facades.seat }),
    b = newBatch();
  facades.classify({ buildings, roads: [], areas: [] });
  stilts.settle(buildings);
  assert.ok(buildings.every((o) => o.stilts?.under > 0));
  assert.ok(facades.addWallGear(b, buildings) > 0, "nothing hangs there at all");
  const low = Math.min(...b.position.filter((_, i) => i % 3 === 1));
  assert.ok(low > buildings[0].stilts.under - 1e-9, `${(low / METRE).toFixed(2)} m above the ground`);
});
const newBatch = () => ({
  position: [], normal: [], index: [], kind: [],
  push(x, y, z, nx, ny, nz, c, u, v, kind) {
    assert.ok(c.isColor && [x, y, z, nx, ny, nz, u, v, kind].every(Number.isFinite));
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.kind.push(kind);
    return this.position.length / 3 - 1;
  },
});
/** What is drawn below some houses, with rays to look at it. */
function draw(buildings, { ground = () => 0, compact = false } = {}) {
  const { seat } = createFacades({ ground, unit: UNIT, vertical: METRE }),
    stilts = createStilts({ ground, unit: UNIT, vertical: METRE, seat }),
    [base, near] = [newBatch(), newBatch()];
  stilts.settle(buildings);
  for (const b of buildings) if (b.stilts) stilts.base(base, b, new T.Color("#998877"));
  const cars = stilts.near(near, buildings, compact),
    geometry = new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(base.position, 3)).setIndex(base.index),
    mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  /** Metres from a place `out` metres before a house, `s` along its front, straight in, `up` metres high. */
  const look = ({ stilts: { at, ix, iz } }, s, up, out = 2) => {
    const [x, z] = at(s, -out),
      ray = new T.Raycaster(new T.Vector3(x, ground(x, z) + up * METRE, z), new T.Vector3(ix, 0, iz));
    return (ray.intersectObject(mesh)[0]?.distance ?? Infinity) * UNIT - out;
  };
  return { stilts, base, near, cars, look };
}

test("only houses that the map tells stand on columns, and none that has changed since", () => {
  const buildings = [house([12, 12]), house([12, 12], { x: 40 }), house([12, 12], { x: 80 })].map(({ stilts, ...b }) => b),
    list = [0, 1].map((i) => [i, outlineHash(buildings[i].p, PRECISION)]);
  list[1][1] += 1;
  applyStilts(buildings, list, PRECISION);
  applyStilts(buildings, undefined, PRECISION);
  assert.deepEqual(buildings.map((b) => Boolean(b.stilts)), [true, false, false]);
});

test("one looks in between the columns as far as the wall behind the cars", () => {
  for (const [size, more] of [[[14, 13], {}], [[9, 9], { angle: 0.7, x: 90 }], [[12, 12], { angle: 3, notch: 5 }], [[11, 10], { x: 30, z: 77 }]]) {
    const b = house(size, more),
      { look, stilts } = draw([b]),
      { bays, stairs, count, wide } = b.stilts;
    assert.ok(count >= 2 && count <= 4 && bays.length === count + 1, `${count} bays`);
    for (let i = 0; i < count; i++) assert.ok(Math.abs(look(b, (bays[i] + bays[i + 1]) / 2, 1.2) - 5.3) < 0.05, `bay ${i} of ${size}`);
    assert.ok(look(b, (stairs[0] + stairs[1]) / 2, 1.2) < 1, "the stairs are closed");
    // Columns: at the open end, and never more than two cars apart.
    const posts = Array.from({ length: Math.round(wide * 20) }, (_, i) => (i + 0.5) / 20).filter((s) => look(b, s, 1.2) < 0.3 && (s < stairs[0] || s > stairs[1])),
      open = stairs[0] > 0 ? 0 : wide;
    assert.ok(posts.some((s) => Math.abs(s - open) < 0.6), "a column at the corner");
    assert.ok(posts.every((s) => bays.some((m) => Math.abs(m - s) < 0.3)), "none stands before a car");
    const free = [...posts, stairs[0] > 0 ? stairs[0] : stairs[1]].sort((p, q) => p - q);
    assert.ok(free.every((s, i) => !i || s - free[i - 1] < 6.5), "the rooms above are carried");
    assert.equal(stilts.gates([-9, 9, -9, 9]).length, 1);
  }
});

test("on a slope nothing floats, and where it is too steep a house stays an ordinary one", () => {
  const slope = (k) => (x, z) => 0.4 + z * k + x * k * 0.3; // units per unit; heights are drawn 1.65 times
  const b = house([12, 11], { angle: 0.4 }),
    { base, cars, look } = draw([b], { ground: slope(0.1) });
  assert.ok(b.stilts, "a gentle one is fine");
  assert.ok(look(b, (b.stilts.bays[0] + b.stilts.bays[1]) / 2, 1.2) > 5);
  const { under, crest } = b.stilts;
  for (let i = 0; i < base.position.length; i += 12) {
    const low = Math.min(...[1, 4, 7, 10].map((k) => base.position[i + k])),
      flat = Math.abs(base.normal[i + 1]) > 0.5;
    for (const k of [0, 3, 6, 9]) {
      const [x, y, z] = base.position.slice(i + k, i + k + 3),
        up = (y - slope(0.1)(x, z)) / METRE;
      if (flat) assert.ok(Math.abs(y - under) < 1e-9 || (up > 0.05 && up < 0.3), `a floor ${up} m up`);
      else assert.ok(y === under || (y === low && up < 0), `a wall that begins ${up} m up`);
    }
  }
  assert.ok(under > crest + 2.5 * METRE);
  for (const { x, y, z } of cars) assert.ok(y >= slope(0.1)(x, z) && y < slope(0.1)(x, z) + 0.6 * METRE, "cars stand on the floor");
  // Up from the street, and along it.
  const steep = [house([12, 11]), house([12, 11], { angle: Math.PI / 2 })];
  draw([steep[0]], { ground: (x, z) => 2 + z * 0.35 });
  draw([steep[1]], { ground: (x, z) => 2 + z * 0.15 });
  assert.deepEqual(steep.map((o) => o.stilts), [null, null]);
  const small = [house([6.5, 11]), house([12, 7])];
  draw(small);
  assert.deepEqual(small.map((o) => o.stilts), [null, null], "no room for cars");
});

test("cars stand in the bays, under the roof, and every one has its way out", () => {
  const homes = Array.from({ length: 24 }, (_, i) => house([9 + (i % 6), 10 + (i % 3)], { x: (i % 6) * 30 - 75, z: Math.floor(i / 6) * 40 - 60, angle: i * 0.1 })),
    { cars, stilts, near } = draw(homes),
    bays = homes.reduce((sum, b) => sum + b.stilts.count, 0);
  assert.ok(cars.length > 0.3 * bays && cars.length < 0.7 * bays, `${cars.length} cars in ${bays} bays`);
  for (const { x, z, ux, uz } of cars) {
    const b = homes.find(({ box: [x0, x1, z0, z1] }) => x > x0 && x < x1 && z > z0 && z < z1),
      { at, ix, iz, wide } = b.stilts,
      [ax, az] = at(0, 0),
      o = ((x - ax) * ix + (z - az) * iz) * UNIT;
    assert.ok(o > 2.3 && o < 5.3 - 2.3, `${o} m in`);
    assert.ok(Math.abs(Math.abs(ux * ix + uz * iz) - 1) < 1e-9 && wide > 0);
    const before = [x - (ix * (o + 2)) / UNIT, z - (iz * (o + 2)) / UNIT];
    assert.ok(stilts.drives(...before) && !stilts.drives(x, z) && !stilts.drives(x - (ix * 14) / UNIT, z - (iz * 14) / UNIT));
  }
  const again = draw(homes.map((b) => ({ ...b, stilts: true })));
  assert.deepEqual([again.cars, again.near.position], [cars, near.position], "the same every time");
  assert.ok(draw(homes.map((b) => ({ ...b, stilts: true })), { compact: true }).near.position.length < 0.7 * near.position.length, "less on a phone");
});

test("the pavement before one is lowered, and it is no shop and has no yard", () => {
  const b = house([12, 11], { z: 8 }),
    street = [[-60, 0], [60, 0]].map((q) => q.map((n) => n / UNIT)),
    map = { buildings: [b], areas: [], roads: [{ kind: "minor", w: 6, bridge: false, p: street, box: [-0.4, 0.4, 0, 0] }] },
    { stilts } = draw([b]);
  assert.equal(planRetailDriveways(map.roads, () => 0, stilts.gates([-9, 9, -9, 9])).length, 1);
  createFacades({ ground: () => 0, unit: UNIT, vertical: METRE }).classify(map);
  assert.equal(b.shop, false);
  assert.ok([FAMILY.brick, FAMILY.picture].includes(familyOf(b.style)), "no ground floor of granite upstairs");
  const row = (stilts) => [0, 1, 2, 3, 4].map((i) => ({ ...house([12, 11], { z: 8, x: 20 * i - 50 }), stilts })),
    yards = (stilts) => homePlots({ ...map, buildings: row(stilts) }, UNIT).near([-1, 1, -1, 1]).reduce((sum, { cars, pieces }) => sum + cars.length + pieces.length, 0);
  assert.ok(yards(undefined) > 0);
  assert.equal(yards(true), 0, "nobody parks before the way in");
  assert.equal(alleyKind(b, true), null, "no pots in the way");
  assert.equal(alleyKind({ ...b, stilts: undefined }, true), "pots");
});

test("about a third of the larger homes of a quarter of villas are told, none at a crossing", async () => {
  let [on, all] = [0, 0];
  for (const seed of [1, 2, 3, 4]) {
    const plan = plain({ seed }),
      { buildings } = layOut(plan),
      { places, stilts } = filesOf(plan).known,
      homes = buildings.filter(({ type, h }) => type === 0 && h >= 10);
    assert.deepEqual(places, []);
    assert.deepEqual(stilts.map(([i]) => buildings[i]), buildings.filter((b) => b.stilts));
    for (const b of buildings) if (b.stilts) assert.ok(homes.includes(b), "of homes with three storeys and more");
    on += stilts.length;
    all += homes.length;
  }
  assert.ok(on > 0.22 * all && on < 0.45 * all, `${on} of ${all}`);
  for (const name of names) {
    const { plan } = await import(pathToFileURL(`${example(name)}plan.mjs`).href),
      { streets } = filesOf(plan);
    for (const { p, stilts } of layOut(plan).buildings) {
      if (!stilts) continue;
      const before = [0, 1].map((k) => (p[0][k] + p[1][k]) / 2),
        close = [...streets.crossings, ...streets.signals].filter(([x, z]) => gap([x * UNIT, z * UNIT], before) < 15.9);
      assert.deepEqual(close, [], `${name}: ${before}`);
    }
  }
  const old = filesOf(complete(plain({ zoneAt: () => "old" }))).known;
  assert.deepEqual(old.stilts, []);
});
