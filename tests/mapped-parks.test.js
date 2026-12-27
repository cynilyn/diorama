// Fills the mapped car parks of small maps and of the example town.
import test from "node:test";
import assert from "node:assert/strict";
import { planAisleParks } from "#engine/aisle-parks.js";
import { gap, inside, meets, signedArea } from "#engine/block-paving.js";
import { shared } from "./overlap.mjs";
import { carParksOf, gatesInUse } from "#engine/grounds.js";
import { planLots } from "#engine/lot-surface.js";
import { createParkedNearby, planMappedParks } from "#engine/mapped-parks.js";
import { planWorks, worksKinds } from "#engine/works-yard.js";

globalThis.window ??= { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };

const unit = 150;
const m = (...points) => points.map(([x, z]) => [x / unit, z / unit]);
const box = (x0, z0, x1, z1) => m([x0, z0], [x1, z0], [x1, z1], [x0, z1]);
const road = (kind, w, ...points) => ({ kind, w, p: m(...points) });
const small = (ring, rest = {}, options) =>
  planMappedParks([{ form: "o", ring }], { areas: [], roads: [], streams: [], buildings: [], ...rest }, unit, options);
const places = (parks) => 2 * parks.reduce((n, o) => n + o.marks.reduce((k, row) => k + row.length - 1, 0), 0);
/** The front and the back of a row in metres. */
const depths = (o) => o.marks.map((row) => row[0].map(([, z]) => Math.round(z * unit * 10) / 10));

test("rows of bays lie along the kerbs of an outline, with an aisle before each of them", () => {
  const [one] = small(box(0, 0, 70, 13)),
    [two] = small(box(0, 0, 70, 18)),
    [four] = small(box(0, 0, 70, 34));
  assert.deepEqual([one, two, four].map((o) => o.marks.length), [1, 2, 4]);
  assert.deepEqual(depths(one), [[5.4, 0.4]], "drivers come from the middle");
  assert.deepEqual(depths(two).map((d) => d.map(Math.round)), [[5, 0], [11, 16]]);
  // Cars turn around the ends of the rows in the middle.
  const lengths = four.marks.map((row) => row.length - 1).sort((a, b) => a - b);
  assert.ok(lengths[1] < lengths[2], lengths.join());
  assert.equal(places(small(box(0, 0, 70, 6))), 28, "a single row beside a street");
  assert.equal(places(small(box(0, 0, 70, 3))), 0, "too shallow for a bay");
});

test("a car park that is too small for a bay has no barrier either", () => {
  const list = [box(0, 0, 40, 34), m([60, 0], [69, 0], [60, 8])].map((ring) => ({ form: "o", ring })),
    parks = planMappedParks(list, { areas: [], roads: [], streams: [], buildings: [] }, unit),
    gates = [[20, 35], [63, -1]].map(([x, z]) => ({ x: x / unit, z: z / unit }));
  assert.deepEqual(parks.map(({ marks }) => marks.length > 0), [true, false]);
  assert.deepEqual(gatesInUse(gates, parks), [gates[0]]);
});

test("a lane inside a car park is its aisle", () => {
  for (const z of [9, 10.5]) {
    const [park] = small(box(0, 0, 70, 19.5), { roads: [road("service", 4, [-20, z], [90, z])] });
    assert.equal(park.marks.length, 2);
    for (const [front, back] of depths(park)) assert.ok(Math.abs(Math.abs(front - z) - 3) < 0.11 && Math.abs(back - z) > 7, `${front} beside ${z}`);
  }
  // Where one runs around it, the cars stand along the kerbs.
  const loop = [road("service", 4, [35, -10], [35, 8], [62, 8], [62, 22], [8, 22], [8, 8], [35, 8])],
    [park] = small(box(0, 0, 70, 30), { roads: loop });
  assert.ok(park.marks.length >= 2 && places([park]) >= 24, `${places([park])} places`);
  for (const row of park.marks)
    for (const [front] of row) assert.ok(loop[0].p.slice(1).every((b, i) => gap(front, front, loop[0].p[i], b) * unit > 2), "on the lane");
});

test("bays give way to all that is mapped, and to those that others laid", () => {
  const ring = box(0, 0, 70, 18),
    free = places(small(ring)),
    spot = box(20, 0, 32, 6);
  for (const [name, rest, options] of [
    ["a house", { buildings: [{ p: spot, type: 2, h: 8 }] }],
    ["a court", { areas: [{ kind: "pitch", rings: [spot] }] }],
    ["a survey", {}, { taken: (_, outline) => meets(outline, spot, 0) }],
    ["other bays", {}, { parks: [{ marks: [[[spot[3], spot[0]], [spot[2], spot[1]]]] }] }],
  ]) {
    const parks = small(ring, rest, options);
    assert.ok(places(parks) < free && places(parks) >= free / 2, `${name}: ${places(parks)} of ${free}`);
    for (const row of parks[0].marks)
      row.slice(1).forEach(([a, b], i) => assert.ok(shared([row[i][0], a, b, row[i][1]], spot) * unit ** 2 < 0.01, name));
  }
  assert.deepEqual(small(ring, { areas: [{ kind: "water", rings: [box(-10, -10, 90, 90)] }] }), [], "a mistake in one of them");
  const twice = planMappedParks([{ ring }, { ring: box(35, 0, 105, 18) }], { areas: [], roads: [], streams: [], buildings: [] }, unit);
  assert.equal(places(twice.slice(0, 1)), free);
  assert.ok(places(twice.slice(1)) < free, "one on top of the other");
});

test("a car park that no street touches has a way to one close by, and to none further off", () => {
  const ring = box(0, 0, 40, 18),
    street = (z) => ({ roads: [road("minor", 6, [-50, z], [90, z])] });
  assert.equal(small(ring, street(20))[0].ground.length, 1, "it lies on the street");
  const [near] = small(ring, street(28));
  assert.equal(near.ground.length, 2);
  const ends = near.ground[1].map(([, z]) => z * unit);
  assert.ok(Math.min(...ends) < 18 && Math.max(...ends) > 23, ends.join());
  assert.equal(small(ring, street(45))[0].ground.length, 1);
  assert.equal(small(ring, { ...street(28), buildings: [{ p: box(-20, 20, 60, 22), type: 2, h: 8 }] })[0].ground.length, 1);
});

test("the asphalt always runs the same way around, as all of it is one path", () => {
  const ring = box(0, 0, 40, 18);
  for (const told of [ring, [...ring].reverse()])
    for (const outline of small(told, { roads: [road("minor", 6, [-50, 28], [90, 28])] })[0].ground) assert.ok(signedArea(outline) > 0);
});

test("where a car park is mapped, none is invented beside it", () => {
  const parks = small(box(0, 0, 40, 18)),
    near = createParkedNearby(parks, unit);
  assert.equal(near(box(60, 0, 80, 20), 30), true);
  assert.equal(near(box(60, 0, 80, 20), 10), false);
  assert.equal(createParkedNearby([{ ...parks[0], mapped: false }], unit)(box(60, 0, 80, 20), 30), false, "found by its aisles alone");
  // A works with a street in front, big enough for car parks of its own.
  const site = { kind: "industrial", rings: [box(0, 0, 400, 300)] },
    map = { areas: [site], roads: [road("minor", 6, [-20, -8], [420, -8])], streams: [], buildings: [{ p: box(150, 100, 250, 200), type: 3, h: 12 }] };
  assert.ok(planWorks(map, { unit })[0].parks.length > 0);
  assert.equal(planWorks({ ...map, parks: small(box(20, 20, 60, 38)) }, { unit })[0].parks.length, 0);
});

test("an aisle inside a mapped car park needs no other one beside it", () => {
  const map = { areas: [], streams: [], buildings: [], roads: [0, 16].map((z) => road("service", 4, [0, z], [60, z])) };
  assert.equal(planAisleParks(map, unit).length, 0, "they may go around a row of houses");
  assert.ok(planAisleParks(map, unit, undefined, [{ ring: box(-5, -8, 65, 24) }]).length > 0);
});

const { loadRegion } = await import("#engine/region.js"),
  map = loadRegion(),
  told = carParksOf((await import("#town/grounds.json")).default),
  own = map.parks.filter((o) => o.mapped),
  sizeOf = (ring) => Math.abs(signedArea(ring)) * unit * unit;
const around = (list, b, d = 0.1) => list.filter(({ box: o }) => o[0] < b[1] + d && o[1] > b[0] - d && o[2] < b[3] + d && o[3] > b[2] - d);

test("the mapped car parks have bays that a car can use", (t) => {
  t.diagnostic(`${own.length} of ${told.length} with ${places(own)} places`);
  assert.ok(own.length >= told.length * 0.98);
  let large = 0,
    empty = 0,
    lost = 0,
    all = 0;
  for (const { ground, marks, box: b } of own) {
    const walls = around(map.buildings, b),
      ways = around(map.roads, b).filter(({ kind, bridge }) => kind !== "path" && kind !== "rail" && !bridge),
      others = around(map.parks, b, 0).filter((o) => o.ground !== ground).flatMap((o) => o.marks).length;
    if (sizeOf(ground[0]) > 500) {
      large++;
      if (!marks.length && !others && !walls.some(({ p }) => meets(p, ground[0], 0))) empty++;
    }
    for (const row of marks)
      for (let i = 1; i < row.length; i++) {
        const [a, c] = [row[i - 1], row[i]],
          bay = [a[0], c[0], c[1], a[1]],
          middle = [0, 1].map((k) => bay.reduce((n, q) => n + q[k], 0) / 4),
          // Where a car stands before it drives in.
          before = [0, 1].map((k) => (a[0][k] + c[0][k]) / 2 + ((a[0][k] - a[1][k]) * 2) / (Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) * unit));
        all++;
        assert.ok(inside([ground[0]], middle), `${middle} is outside`);
        for (const { p } of walls) assert.ok(!meets(bay, p, 0.5 / unit), `${middle} in a building`);
        for (const { p, w } of ways)
          for (let k = 1; k < p.length; k++) assert.ok(gap(middle, middle, p[k - 1], p[k]) * unit > w / 2 + 1, `${middle} on a street`);
        const open = inside([ground[0]], before) || ways.some(({ p, w }) => p.some((q, k) => k && gap(before, before, p[k - 1], q) * unit < w / 2 + 1));
        if (!open) lost++;
      }
  }
  assert.ok(empty <= large * 0.06, `${empty} of ${large} large ones are empty`);
  assert.ok(lost <= all * 0.02, `${lost} of ${all} cannot be reached`);
});

test("the ways into the car parks lead to a street and through nothing", () => {
  for (const { ground: [, drive], box: b } of own) {
    if (!drive) continue;
    const end = [0, 1].map((k) => (drive[0][k] + drive[1][k]) / 2);
    assert.ok(around(map.roads, b).some(({ p, w }) => p.some((q, k) => k && gap(end, end, p[k - 1], q) * unit < w / 2 + 2.5)), `${end}`);
    for (const { p } of around(map.buildings, b)) assert.ok(!meets(drive, p, 0.3 / unit), `${end} through a building`);
  }
});

test("no car park is invented on or beside a mapped one", () => {
  for (const { pad } of planLots(map, { unit }))
    if (pad) for (const { ground } of around(own, [pad.outline[0][0], pad.outline[0][0], pad.outline[0][1], pad.outline[0][1]], 0.3))
      assert.ok(!meets(pad.outline, ground[0], 1 / unit), `${pad.outline[0]}`);
  for (const { kind, rings, parks } of planWorks(map, { unit })) {
    assert.ok(worksKinds.has(kind));
    if (parks.length) assert.ok(!own.some(({ ground }) => inside(rings, ground[0][0])), `${rings[0][0]}`);
  }
});
