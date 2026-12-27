// The vehicles in the lanes of the regional close-up, on small maps and on the example town.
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
const { drawVehicle, fast, greenLight, lanesOf, placeTraffic, VEHICLES } =
  await import("#engine/lane-life.js");
const { createStreetIndex, placeSignals } = await import("#engine/regional-streets.js");

const METRES = 150,
  SIZE = [12, 9.2];
// Far from every landmark and shop of the example town.
const [X, Z] = [200, 200];
const chunk = { x: X - 6, z: Z - 4.6 };
const at = (x, z) => [X + x / METRES, Z + z / METRES];
const road = (points, more) => ({ kind: "secondary", w: 12, bridge: false, p: points.map((q) => at(...q)), ...more });
const none = { stops: [], lights: [], crossings: [] };
function place(roads, { fixtures = none, buildings = [], compact = false, room, occupied } = {}) {
  const index = createStreetIndex({ roads, buildings }, () => 0, occupied);
  return { index, cars: placeTraffic(index, { ...chunk, roads }, SIZE, fixtures, compact, room) };
}
const east = [[-700, 0], [700, 0]],
  south = [[0, -600], [0, 600]];

test("everyone drives on the right, whichever way the street is mapped", () => {
  for (const points of [east, [...east].reverse(), south, [...south].reverse()])
    for (const w of [9, 12, 14]) {
      const { cars } = place([road(points, { w })]);
      assert.ok(cars.length > 6, `${cars.length} vehicles`);
      const ways = new Set();
      for (const { x, z, ux, uz, wide } of cars) {
        // Metres to the right of the middle, for the driver.
        const t = ((z - Z) * ux - (x - X) * uz) * METRES;
        assert.ok(t - wide > 0 && t + wide < w / 2, `${t} m from the middle of ${w} m`);
        ways.add(Math.round(ux) + "," + Math.round(uz));
      }
      assert.equal(ways.size, 2, "Traffic in one direction only");
    }
});

test("each half of a divided road has one direction", () => {
  const { index, cars } = place([road([[-700, 9], [700, 9]], { w: 14 }), road([[700, -9], [-700, -9]], { w: 14 })]);
  assert.ok(cars.length > 6);
  for (const { z, ux } of cars) assert.equal(Math.sign(ux), z > Z ? 1 : -1);
  const seg = index.near(...at(0, 9), 1)[0].seg;
  assert.equal(lanesOf(index, seg, ...at(0, 9), 1).length, 2);
  assert.equal(lanesOf(index, seg, ...at(0, 9), -1).length, 0);
});

test("vehicles wait behind the line at red, and nobody at green", () => {
  const roads = [road(east), road(south)];
  const index = createStreetIndex({ roads, buildings: [] }, () => 0),
    lights = placeSignals(index, X, Z),
    crossings = [at(0, 14), at(0, -14)];
  assert.equal(lights.length, 4);
  const cars = placeTraffic(index, { ...chunk, roads }, SIZE, { stops: [], lights, crossings });
  const queued = cars.filter((o) => o.queued);
  assert.ok(queued.length >= 8, `${queued.length} in the queues`);
  for (const { x, z, ux, uz, half } of queued) {
    assert.ok(!greenLight({ ax: -ux, az: -uz }));
    const before = -((x - X) * ux + (z - Z) * uz) * METRES - half;
    assert.ok(before > 14 + 5, `${before} m before the junction`);
    assert.ok(before < 70);
  }
});

test("a street keeps its signals and its crossings where it narrows", () => {
  // The last stretch of the southern arm is as wide as the lane that goes on from it.
  const points = [[0, 0], [0, 12], [0, 40], [0, 600]],
    side = (widths) => road(points, { kind: "tertiary", w: 9, widths });
  for (const widths of [undefined, [4.4, 5, 9, 9]]) {
    const index = createStreetIndex({ roads: [road(east), side(widths)], buildings: [] }, () => 0);
    const lights = placeSignals(index, X, Z);
    assert.ok(lights.some(({ az }) => az > 0.9), `an arm to the south with ${widths}`);
    const main = index.near(...at(0, 0), 5).find(({ seg }) => seg.w === 12).seg;
    assert.ok(index.crossed(main, ...at(0, 0)), `it crosses with ${widths}`);
  }
});

test("junctions, ends of bridges, rails, buildings and driveways stay free", () => {
  const roads = [
    road(east),
    road(south, { kind: "minor", w: 6 }),
    road([[200, -300], [200, 300]], { bridge: true }),
    road([[-200, -300], [-200, 300]], { kind: "rail", w: 5 }),
    road([[400, 0], [400, 60]], { kind: "service", w: 4 }),
  ];
  const house = [[-420, -8], [-380, -8], [-380, 8], [-420, 8]].map((q) => at(...q));
  const cars = place(roads, { buildings: [{ p: house }] }).cars.filter(({ seg }) => !fast(seg.road));
  assert.ok(cars.length > 4);
  for (const { x, half } of cars)
    for (const [middle, reach] of [[0, 6], [200, 9], [-200, 6.5], [400, 2], [-400, 20]])
      assert.ok(Math.abs((x - X) * METRES - middle) > half + reach, `A vehicle at ${(x - X) * METRES}`);
  for (const more of [{ w: 7 }, { kind: "motorway", w: 16, sunk: true }, { kind: "service", w: 4 }, { kind: "minor", bridge: true }])
    assert.equal(place([road(east, more)]).cars.length, 0, JSON.stringify(more));
  assert.equal(place([road(east)], { occupied: () => true }).cars.length, 0);
});

test("motorways and bridges have traffic of their own, which takes none from the streets", () => {
  const flow = { oneway: 1, lanes: 4, bus: false },
    motorway = road([[-700, 200], [700, 200]], { kind: "motorway", w: 16, flow });
  const { index, cars } = place([road(east), motorway]);
  const quick = cars.filter(({ seg }) => fast(seg.road));
  assert.ok(quick.length > 8, `${quick.length} on the motorway`);
  for (const { ux } of quick) assert.ok(ux > 0.99, "Against the traffic");
  const lanes = new Set(quick.map(({ z }) => ((z - Z) * METRES).toFixed(1)));
  const [seg] = index.segments(motorway);
  assert.equal(lanes.size, lanesOf(index, seg, ...at(0, 200), 1).length, "Every lane is used");
  // The street has the very vehicles that it has without the motorway.
  const plain = (list) => list.filter(({ seg: s }) => !fast(s.road)).map(({ seg: _, ...o }) => o);
  assert.deepEqual(plain(cars), plain(place([road(east)]).cars));
  assert.ok(place([road(east, { bridge: true })]).cars.length > 4);
});

test("a drawn vehicle follows the slope, faces outward and costs what it says", () => {
  const ground = (x, z) => 0.08 * (x - X) + 0.05 * (z - Z);
  const paint = [];
  for (const type of ["van", "bus", "minibus"]) // car-fleet.js draws the cars
    for (const angle of [0, 1, 2.5, 4]) {
      const { half, wide, triangles, vertices } = VEHICLES[type];
      const position = [],
        normal = [],
        index = [];
      const batch = {
        index,
        push(x, y, z, nx, ny, nz, tone, u, v, kind) {
          assert.ok(kind === -1 || (kind === -3 && type !== "van")); // the board glows
          paint.push(tone);
          normal.push([nx, ny, nz]);
          return position.push([x, y, z]) - 1;
        },
      };
      drawVehicle(batch, (_, x, z) => ground(x, z), {
        x: X, z: Z, ux: Math.cos(angle), uz: Math.sin(angle), half, wide, type, seg: null,
      });
      assert.equal(index.length / 3, triangles);
      assert.equal(position.length, vertices);
      assert.equal(new Set(index).size, vertices);
      const heights = position.map(([x, y, z]) => (y - ground(x, z)) / 0.011);
      assert.ok(Math.abs(Math.min(...heights)) < 1e-6, "It floats or sinks");
      assert.ok(Math.max(...heights) > 1.5 && Math.max(...heights) < 3.3);
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = index.slice(i, i + 3).map((n) => position[n]);
        const [p, q] = [b, c].map((o) => o.map((n, k) => n - a[k])),
          n = normal[index[i]];
        const facing =
          (p[1] * q[2] - p[2] * q[1]) * n[0] + (p[2] * q[0] - p[0] * q[2]) * n[1] + (p[0] * q[1] - p[1] * q[0]) * n[2];
        assert.ok(facing > 0, `Triangle ${i / 3} of a ${type} faces away`);
      }
    }
  assert.ok(paint.every((tone) => tone?.isColor));
});

const cost = (cars, what) => cars.reduce((sum, { type }) => sum + VEHICLES[type][what], 0);

test("the room that is left limits the traffic", () => {
  assert.equal(place([road(east)], { room: 0 }).cars.length, 0);
  assert.equal(place([road(east)], { room: -50 }).cars.length, 0);
  const { cars } = place([road(east)], { room: 150 });
  assert.ok(cars.length > 0 && cost(cars, "vertices") <= 150);
});

/* ---------- The example town ---------- */

const { default: region } = await import("#town/region.json");
const [,,] = region.bounds;

