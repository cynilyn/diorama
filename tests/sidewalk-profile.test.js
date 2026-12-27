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
const { indexStreets } = await import("#engine/walk-paving.js");
const { makeWalkwayHeight, walkwayHeight, RISE, RUN } = await import("#engine/sidewalk-profile.js");
const { pavementOf } = await import("#engine/road-metres.js");
const { regionGround, loadRegion } = await import("#engine/region.js");
const { default: streets } = await import("#town/streets.json");

const METRES = 150;
const flat = () => 0;
// Synthetic streets are in metres; the map wants units.
const road = (kind, w, points, bridge = false) => ({
  kind, w, bridge, p: points.map((q) => q.map((n) => n / METRES)),
});
const main = (w = 12) => road("secondary", w, [[-100, 0], [100, 0]]);
function profile(roads, crossings = []) {
  const segments = indexStreets({ roads }, flat)(0, 0, 200);
  const height = makeWalkwayHeight(segments, crossings.map((q) => q.map((n) => n / METRES)));
  return (x, z) => height(x / METRES, z / METRES);
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what ?? ""} ${a}, not ${b}`);
/** Steepest slope of the profile along a line. */
function steepest(at, [ax, az], [bx, bz]) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
  let most = 0,
    last = at(ax, az);
  for (let i = 1; i <= n; i++) {
    const next = at(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
    most = Math.max(most, Math.abs(next - last) / 0.05);
    last = next;
  }
  return most;
}

test("a pavement stands 15 cm high from the exact kerb line to its back, which is further off on a main street", () => {
  const at = profile([main(12)]);
  for (const side of [-1, 1]) {
    for (const d of [6, 6.001, 7, 7.9, 9.5]) near(at(3, side * d), RISE, `${d} m`);
    for (const d of [0, 3, 5.98, 9.52, 12]) near(at(3, side * d), 0, `${d} m`);
  }
  for (const [kind, wide] of [["minor", 2], ["tertiary", 2.5], ["primary", 3.5]]) {
    const beside = profile([road(kind, 9, [[-100, 0], [100, 0]])]);
    near(beside(3, 4.49 + wide), RISE, kind);
    near(beside(3, 4.52 + wide), 0, kind);
  }
  // Positions of a mesh are single floats.
  for (let x = -90; x < 90; x += 0.37)
    near(at(Math.fround(x / METRES) * METRES, Math.fround(6 / METRES) * METRES), RISE);
  // Far from the origin, on a street at an angle, too.
  const [ux, uz] = [Math.cos(0.7), Math.sin(0.7)],
    [ox, oz] = [-9000, 13000];
  const segments = indexStreets(
    { roads: [road("minor", 6, [[ox, oz], [ox + 80 * ux, oz + 80 * uz]])] }, flat,
  )(ox, oz, 200);
  const height = makeWalkwayHeight(segments, []);
  for (let s = 5; s < 75; s += 0.31)
    near(
      height(
        Math.fround((ox + ux * s - uz * 3) / METRES), Math.fround((oz + uz * s + ux * 3) / METRES),
      ),
      RISE,
    );
});

test("motorways, ramps, bridges, tracks, lanes and footpaths have none", () => {
  for (const [kind, w, bridge] of [
    ["motorway", 16], ["primary", 7], ["primary", 14, true], ["minor", 6, true],
    ["rail", 5], ["service", 4], ["path", 2],
  ]) {
    const at = profile([road(kind, w, [[-60, 0], [60, 0]], bridge)]);
    for (let z = -12; z <= 12; z += 0.25) near(at(0, z), 0, kind);
  }
});

test("zebra crossings are level for their whole width, with gentle ramps", () => {
  const at = profile([main(12)], [[10, 0.5]]);
  for (const side of [-1, 1])
    for (const d of [6, 7, 8]) {
      for (let s = -2.5; s <= 2.5; s += 0.25) near(at(10 + s, side * d), 0, "On the crossing");
      near(at(10 + 6.5, side * d), RISE, "Where the paint goes on");
      near(at(10 - 6.5, side * d), RISE);
      assert.ok(steepest(at, [0, side * d], [20, side * d]) < 0.1);
    }
  // One beside another street changes nothing here.
  near(profile([main(12)], [[10, 20]])(10, 7), RISE);
});

test("a side street opens its own side only, down to the road at the whole corner", () => {
  for (const [kind, w] of [["minor", 6], ["service", 4], ["primary", 7]]) {
    const at = profile([main(12), road(kind, w, [[0, 0], [0, 80]])]);
    for (const d of [6, 7, 8]) {
      for (let x = -w / 2; x <= w / 2; x += 0.25) near(at(x, d), 0, `${kind} mouth`);
      for (let x = -20; x <= 20; x++) near(at(x, -d), RISE, "The far side");
      near(at(w / 2 + Math.max(0.5, pavementOf({ kind })) + RUN + 0.01, d), RISE);
      assert.ok(steepest(at, [-15, d], [15, d]) < 0.1, kind);
    }
  }
  const at = profile([main(12), road("minor", 6, [[0, 0], [0, 80]])]);
  for (let a = 0; a <= 2; a += 0.25)
    for (let b = 0; b <= 3.5; b += 0.25) near(at(3 + a, 6 + b), 0, "The corner of a wide pavement and a narrow one");
  near(at(4, 30), RISE, "The side street has its own pavement");
  assert.ok(steepest(at, [4, 6], [4, 30]) < 0.1);
  // A crossroads opens both sides.
  const cross = profile([main(12), road("minor", 6, [[0, -80], [0, 80]])]);
  for (const z of [7, -7]) near(cross(0, z), 0);
});

test("a street goes on evenly through bends, new numbers and side streets' nodes", () => {
  const parts = [
    road("secondary", 12, [[-100, 0], [-40, 0], [0, 0]]),
    road("secondary", 12, [[60, 0], [0, 0]]), // drawn the other way round
    road("secondary", 12, [[60, 0], [61, 0], [100, 0]]),
  ];
  const at = profile(parts);
  for (let x = -90; x <= 90; x += 0.1) for (const z of [6, 7, -8]) near(at(x, z), RISE, `${x}`);
  // The wedge on the outside of a bend, and the inside.
  const bend = profile([road("minor", 6, [[-50, 0], [0, 0], [40, 40]])]);
  for (let a = 0; a <= 45; a += 5) {
    const t = (a * Math.PI) / 180;
    near(bend(Math.sin(t) * 4, -Math.cos(t) * 4), RISE, `${a} degrees`);
  }
  near(bend(0, 0), 0);
  // A split at a node changes neither the far side nor the mouth.
  const split = profile([...parts, road("minor", 6, [[0, 0], [0, 50]])]);
  near(split(0, -7), RISE);
  near(split(0, 7), 0);
});

test("an open end runs out level, without a cap around it", () => {
  // The last segments are shorter than the ramp.
  const at = profile([road("minor", 6, [[-50, 0], [-1, 0], [0, 0]])]);
  assert.ok(at(-0.01, 4) < 0.001);
  near(at(-RUN - 0.01, 4), RISE);
  assert.ok(steepest(at, [-10, 4], [5, 4]) < 0.1);
  for (let x = 0.02; x < 8; x += 0.1) for (const z of [-4, 0, 4]) near(at(x, z), 0);
  // A drawn bridge goes on where the street ends.
  const bridge = profile([
    road("secondary", 12, [[-50, 0], [0, 0]]), road("secondary", 12, [[0, 0], [80, 0]], true),
  ]);
  assert.ok(bridge(-0.01, 7) < 0.001);
  near(bridge(-10, 7), RISE);
});

test("a divided road has no hump on its median, also where the twin ends", () => {
  for (const gap of [15, 18, 24]) {
    const at = profile([
      road("primary", 14, [[-100, 0], [100, 0]]),
      road("primary", 14, [[0, gap], [-90, gap]]),
    ]);
    for (let x = -80; x <= 0; x += 1)
      for (let z = 7; z <= gap - 7; z += 0.25) near(at(x, z), 0, `Median of ${gap} m`);
    near(at(-40, -8), RISE);
    near(at(-40, gap + 8), RISE);
    assert.ok(steepest(at, [-20, 8], [20, 8]) < 0.1);
  }
});

test("segments without the fields of a walk's paving give the same profile", () => {
  const roads = [
    road("minor", 6, [[-60, 0], [0, 0], [-5, 60]]), // a sharp bend
    road("service", 4, [[-30, 0], [-30, 40]]), road("rail", 5, [[-50, -40], [-50, 40]]),
    road("path", 2, [[-20, -40], [-20, 40]]),
  ];
  const segments = indexStreets({ roads }, flat)(0, 0, 200);
  const short = segments.map(({ road, kind, w, ax, az, bx, bz, ux, uz, l }) => ({
    road, kind, w, ax, az, bx, bz, ux, uz, l,
  }));
  const [long, brief] = [segments, short].map((list) => makeWalkwayHeight(list, []));
  let most = 0;
  for (let x = -70; x < 20; x += 0.5)
    for (let z = -10; z < 70; z += 0.5) {
      const h = long(x / METRES, z / METRES);
      assert.equal(brief(x / METRES, z / METRES), h);
      most = Math.max(most, h);
    }
  assert.equal(most, RISE);
});

test("walkwayHeight() is the same profile, made once for two lists", () => {
  const segments = indexStreets({ roads: [main()] }, flat)(0, 0, 100),
    crossings = [[0, 0]];
  const height = makeWalkwayHeight(segments, crossings);
  for (let x = -8; x <= 8; x += 0.5)
    for (let z = -9; z <= 9; z += 0.5)
      assert.equal(
        walkwayHeight(x / METRES, z / METRES, segments, crossings), height(x / METRES, z / METRES),
      );
  assert.equal(walkwayHeight(0, 0, []), 0);
  let reads = 0;
  const watched = new Proxy(segments, { get: (own, k) => (reads++, Reflect.get(own, k)) });
  walkwayHeight(0, 0, watched, crossings);
  const once = reads;
  walkwayHeight(0.01, 0, watched, crossings);
  assert.equal(reads, once, "The lists are read again");
});

/* ---------- The example town ---------- */

const map = loadRegion(),
  around = indexStreets(map, regionGround);
const site = [0, -0.2]; // beside the middle of the town
function realAt([x, z], reach = 400) {
  const segments = around(x * METRES, z * METRES, reach);
  return { segments, height: makeWalkwayHeight(segments, streets.crossings) };
}
test("a chunk of kerbs asks for some milliseconds", () => {
  const { height } = realAt(site, 1000);
  height(...site);
  const start = performance.now();
  for (let i = 0; i < 200000; i++)
    height(site[0] + ((i % 447) - 223) / 300, site[1] + (Math.floor(i / 447) - 223) / 300);
  const each = ((performance.now() - start) / 200000) * 1000;
  assert.ok(each < 25, `${each.toFixed(2)} microseconds a place`); // about 1, unless the machine is busy
});

test("before a paved bridge a pavement keeps its height", () => {
  const street = road("tertiary", 9, [[-100, 0], [0, 0]]);
  assert.ok(profile([street])(-0.5, 5.5) < RISE / 3, "without one it comes down");
  near(profile([{ ...street, on: [[0, 0]] }])(-0.5, 5.5), RISE, "it goes on");
});
