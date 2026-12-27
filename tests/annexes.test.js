// What the rules add to a plan by themselves: hills below woods, a hall beside a subway station, a car park
// beside a driving range, and sand along a river.
import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { withHalls, withRangeParks } from "#maker/annexes.mjs";
import { faultsOf } from "#maker/faults.mjs";
import { areaOf, between, gap, inside, middleOf, rectangle, toLine } from "#maker/geometry.mjs";
import { withHills } from "#maker/hills.mjs";
import { viewsOf } from "#maker/taken.mjs";
import { complete, layOut } from "#maker/town.mjs";
import { bedOf, leveesOf, shoresOf, streamOf } from "#maker/water.mjs";
import { example, plain } from "./examples.mjs";

const faults = (plan) => faultsOf(complete(plan), layOut(plan));
const north = ([, z]) => (z < -40 ? "wood" : "villa"),
  grid = (step, half = 144) => Array.from({ length: Math.floor((2 * half) / step) + 1 }, (_, i) => i * step - half),
  streets = [{ kind: "secondary", lanes: 4, w: 14, p: [[-150, 0], [150, 0]] }, { kind: "minor", p: [[0, 0], [0, 150]] }];

test("a flat wood rises like a hill, and nothing else does", () => {
  const { height } = complete(plain({ streets, zoneAt: north }));
  assert.ok(height([0, -140]) > 25, `${height([0, -140])} m`);
  for (const x of grid(12)) for (const z of grid(12)) if (z > -40) assert.ok(Math.abs(height([x, z]) - 2) < 0.05, `${x}, ${z}`);
  assert.deepEqual(faults(plain({ streets, zoneAt: north })), []);
});

test("the ridges of a deep wood without a way through it are no cliffs", () => {
  const deep = ([, z]) => (z > 40 ? "wood" : "villa"),
    street = [streets[0], { kind: "minor", p: [[0, -150], [0, 40]] }];
  for (const [size, seed] of [[500, 1], [500, 2], [800, 3], [800, 4]]) {
    const { height } = complete(plain({ size, seed, zoneAt: deep, streets: street })),
      places = grid(12, size / 2 - 12).flatMap((x) => grid(12, size / 2 - 12).map((z) => [x, z])),
      steepest = Math.max(...places.map(([x, z]) => Math.max(Math.abs(height([x + 6, z]) - height([x - 6, z])), Math.abs(height([x, z + 6]) - height([x, z - 6]))) / 12));
    assert.ok(steepest < 1.1, `${steepest.toFixed(2)} on ${size} m, seed ${seed}`); // 50 degrees, which faultsOf() tells, are 1.21
    assert.ok(Math.max(...places.map(height)) > 80, "and still a mountain");
  }
});

test("a hill has no cliff, also between edges of different heights", () => {
  // The wood lies between a low and a high terrace.
  const terraces = ([, z]) => 2 + 18 * Math.max(0, Math.min(1, (-z - 60) / 60)),
    { height } = complete(plain({ streets, height: terraces, zoneAt: ([, z]) => (z < -40 && z > -130 ? "wood" : "villa") }));
  for (const x of grid(12)) for (let z = -144; z < 140; z += 4) {
    const rise = Math.abs(height([x, z]) - height([x, z + 4])) / 4;
    assert.ok(rise < 1.1, `${rise.toFixed(2)} at ${x}, ${z}`);
  }
});

test("a hill rises whatever other plan has the same height()", () => {
  const height = ([x]) => 5 + x * 0.01;
  complete(plain({ streets, height, zoneAt: () => "farm" }));
  assert.ok(complete(plain({ streets, height, zoneAt: north })).height([0, -140]) > 25);
});

test("a hill that the plan has shaped, a grove and a wood below a cable car stay as they are", () => {
  const same = (more) => {
    const plan = complete(plain({ streets, ...more }));
    for (const q of [[0, -140], [60, -90], [-90, -60]]) assert.ok(Math.abs(plan.height(q) - (more.height ?? (() => 2))(q)) < 0.05, `${q}`);
  };
  same({ zoneAt: north, height: ([, z]) => 2 + 0.6 * Math.max(0, -z - 40) });
  same({ zoneAt: ([x, z]) => (z < -50 && z > -80 ? "wood" : "villa") });
  same({ zoneAt: north, height: ([, z]) => 2 + 0.2 * Math.max(0, -z - 40), cableCars: [{ p: [[100, -20], [100, -140]] }] });
});

test("the woods of an old European town stay on the ground that the plan tells", () => {
  const { height } = complete(plain({ theme: "european", streets, zoneAt: ([, z]) => (z < -40 ? "wood" : "cottage") }));
  for (const q of [[0, -140], [60, -90], [-90, -60]]) assert.ok(Math.abs(height(q) - 2) < 0.05, `${height(q)} m at ${q}`);
});

test("a plan that is completed twice gets its hills, halls and car parks once", () => {
  const once = complete(plain({ streets, zoneAt: north, subways: [{ name: "빈터", x: 60, z: 4 }], ranges: [rectangle(-80, 80, 40, 70)] })),
    twice = complete(once);
  for (const q of [[0, -140], [60, -90]]) assert.equal(twice.height(q), once.height(q));
  for (const part of ["sites", "parking", "streets"]) assert.equal(twice[part].length, once[part].length, part);
  assert.equal(withHills(once), once);
  assert.equal(withHalls(once), once);
  assert.equal(withRangeParks(once), once);
});

test("a town with a hill that is only raised a little is the same if it is completed twice", async () => {
  const { plan } = await import(pathToFileURL(`${example("deulmaru")}plan.mjs`).href),
    once = complete(plan),
    twice = complete(once);
  for (const x of grid(24, 192)) for (const z of grid(24, 192)) assert.ok(Math.abs(twice.height([x, z]) - once.height([x, z])) < 0.05, `${x}, ${z}`);
});

test("two stations close to each other have a hall each, and each button leads to its own", () => {
  const plan = complete(plain({
      size: 500, streets: [{ kind: "secondary", lanes: 4, w: 14, p: [[-250, 0], [250, 0]] }, { kind: "minor", p: [[0, -250], [0, 250]] }],
      subways: [{ name: "동", x: 110, z: 14 }, { name: "서", x: 20, z: 14 }], sites3d: [["동역", 110, 14, 0.8], ["서역", 20, 14, 0.8]],
    })),
    halls = new Map(plan.sites.map(({ known: [name], keep }) => [name, middleOf(keep)]));
  assert.deepEqual([...halls.keys()], ["동역", "서역"]);
  for (const { name, x, z } of viewsOf(plan)) assert.ok(gap([x, z], halls.get(name)) < 12, `${name} at ${x}, ${z}`);
});

test("the hall of a station shows its front to whoever looks at the town from the south", () => {
  const { sites } = complete(plain({ zoneAt: () => "old", subways: [{ name: "가람", x: 60, z: 0 }] })),
    [a, b, c] = sites.find(({ known }) => known?.[1] === "metro").buildings[0].p;
  assert.ok((a[1] + b[1]) / 2 > (a[1] + c[1]) / 2 + 3, JSON.stringify([a, b, c]));
});

test("a subway station gets a hall with its name beside its street, unless the plan has one", () => {
  const subways = [{ name: "빈터", x: 60, z: 4 }],
    { sites } = complete(plain({ streets, zoneAt: () => "centre", subways }));
  assert.equal(sites.length, 1);
  assert.deepEqual(sites[0].known, ["빈터역", "metro"]);
  const own = toLine(streets[0].p, middleOf(sites[0].keep)).d;
  assert.ok(own > 10 && own < 30, `${own} m from the street`);
  assert.deepEqual(faults(plain({ streets, zoneAt: () => "centre", subways })), []);
  const told = { known: ["빈터역", "metro"], keep: rectangle(60, 24, 24, 20), buildings: [{ p: rectangle(60, 26, 18, 11), h: 5, type: 2 }] };
  assert.equal(complete(plain({ streets, zoneAt: () => "centre", subways, sites: [told] })).sites.length, 1);
  assert.equal(complete(plain({ streets, zoneAt: () => "park", subways })).sites.length, 0, "no house stands in a park");
});

test("an old European town gets the stairs of a station only, as the hall would be a Korean building", () => {
  const plan = plain({ theme: "european", streets, zoneAt: ([x]) => (x > 20 ? "station" : "cottage"), subways: [{ name: "빈터", x: 60, z: 4 }] });
  assert.deepEqual(complete(plan).sites, []);
  assert.deepEqual(faults(plan).filter((fault) => /known|빈터/.test(fault)), []);
  assert.equal(complete({ ...plan, theme: undefined, zoneAt: () => "station" }).sites.length, 1, "there is room for one");
});

test("a driving range gets a car park, with a lane if it lies far from the street", () => {
  for (const at of [55, 95]) {
    const range = rectangle(-80, at, 40, 70),
      given = plain({ streets, ranges: [range] }),
      plan = complete(given),
      [ring] = plan.parking;
    assert.equal(plan.parking.length, 1, `${at}`);
    const off = between([...ring, ring[0]], range);
    assert.ok(off >= 12 && off < 30, `${off} m from the nets`);
    assert.ok(plan.streets.some(({ kind, p }) => kind === "service" && inside(ring, p.at(-1))), "a way in");
    assert.ok(layOut(plan).ways.every(({ drives }) => drives), "that the rules know");
    assert.deepEqual(faults(given), []);
  }
  const own = rectangle(-30, 80, 24, 34);
  assert.equal(complete(plain({ streets, ranges: [rectangle(-80, 80, 40, 70)], parking: [own] })).parking.length, 1);
});

test("the sand along a river leaves the water its course, and none lies at a bridge", () => {
  const p = [[-300, 0], [300, 0]],
    river = streamOf({ kind: "river", p, w: 34 }),
    shores = shoresOf(river, [[0, 0]]),
    bed = bedOf(river),
    off = shores.map(([x, z]) => [x, Math.abs(z)]);
  assert.ok(Math.min(...off.map(([, z]) => z)) >= 8.5, "the engine paints a brook along the middle");
  assert.ok(Math.max(...off.map(([, z]) => z)) <= 17.1);
  assert.ok(off.some(([, z]) => z < 13) && areaOf(shores) < 0.97 * 34 * 600, "sand here and there");
  for (const [x, z] of off) if (Math.abs(x) < 12) assert.ok(z > 16.5, `${z} at the bridge`);
  for (const q of shores) assert.ok(bed(q) > 0.5, "water above its bed");
});

test("grass lies between a river and the fields beside it, and nowhere else", () => {
  const river = streamOf({ kind: "river", p: [[-150, 0], [150, 0]], w: 20 }),
    rings = leveesOf(river, ([, z]) => (z < 0 ? "farm" : "villa"));
  assert.equal(rings.length, 1);
  const zs = rings[0].map(([, z]) => z);
  assert.ok(Math.min(...zs) < -18 && Math.min(...zs) > -25 && Math.max(...zs) < 0, `${zs}`);
  assert.deepEqual(leveesOf(river, () => "park"), []);
});
