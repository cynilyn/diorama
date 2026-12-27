import test from "node:test";
import assert from "node:assert/strict";
import { createWalkPath, METRES, VERTICAL } from "#engine/walk-path.js";

// Walkers climb kerbs once the crossings of the town are there, which the engine reads by itself.
await import("#town/streets.json");
const KERB = 0.15 * VERTICAL;

const m = (metres) => metres / METRES;
const road = (p, more = {}) => ({ kind: "minor", w: 6, bridge: false, p, ...more });
const house = (x0, x1, z0, z1) => ({ p: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] });
const flat = () => 0;
const close = (a, b, error = 1e-6) =>
  assert.ok(Math.abs(a - b) < error, `${a} is not close to ${b}`);

// A street to the east and one to the south, which meet at the origin.
const cross = [road([[-2, 0], [2, 0]]), road([[0, -2], [0, 2]])];

test("streets carry a walker, and the ground beside them does not", () => {
  const path = createWalkPath({ roads: cross, buildings: [] }, flat);
  assert.equal(path.floorAt(1, 0), 0);
  close(path.floorAt(1, m(4.9)), KERB);
  assert.equal(path.floorAt(1, m(5.1)), null);
});

test("a walker turns off at a junction", () => {
  const path = createWalkPath({ roads: cross, buildings: [] }, flat);
  const middle = path.move({ x: -0.5, z: 0, floor: 0 }, 0.5, 0);
  close(middle.x, 0);
  const south = path.move(middle, 0, 1);
  close(south.z, 1);
});

test("nobody leaves the street or passes a building", () => {
  const buildings = [house(1, 1.2, -0.1, 0.1)];
  const path = createWalkPath({ roads: cross, buildings }, flat);
  const stopped = path.move({ x: 0.5, z: 0, floor: 0 }, 1.4, 0);
  assert.ok(stopped.x < 1, "it stops before the wall");
  assert.ok(!path.built(stopped.x, stopped.z));
  const edge = path.move({ x: 0.5, z: 0, floor: 0 }, 0, 1);
  assert.ok(edge.z <= m(5) + 1e-9);
});

test("a slanted move slides along the kerb", () => {
  const path = createWalkPath({ roads: [cross[0]], buildings: [] }, flat);
  const end = path.move({ x: 0, z: 0, floor: 0 }, 0.5, 0.2);
  assert.ok(end.x > 0.3);
  assert.ok(end.z <= m(5) + 1e-9);
});

test("a bridge and the road below it stay apart", () => {
  const roads = [
    road([[-3, 0], [-1, 0]], { w: 9 }),
    road([[-1, 0], [0, 0], [1, 0]], { w: 9, bridge: true }),
    road([[1, 0], [3, 0]], { w: 9 }),
    road([[0, -2], [0, 2]]),
  ];
  const path = createWalkPath({ roads, buildings: [] }, flat);
  const top = path.move({ x: -1.5, z: 0, floor: 0 }, 1.5, 0);
  close(top.x, 0, 1e-4);
  assert.ok(top.floor > 0.05, "on the deck");
  const over = path.move(top, 1.5, 0);
  assert.equal(over.floor, 0);
  assert.ok(over.x > 1.4);
  const under = path.move({ x: 0, z: -1, floor: 0 }, 0, 2);
  close(under.z, 1, 1e-4);
  assert.equal(under.floor, 0);
});

test("a walk starts beside the nearest open street, looking along it", () => {
  // Far from every square of the example town.
  const roads = [
    road([[48, 0], [52, 0]], { kind: "motorway", w: 16 }),
    road([[48, 1], [52, 1]]),
  ];
  const buildings = [house(49.9, 50.02, 0.9, 1.1)];
  const path = createWalkPath({ roads, buildings }, flat);
  // Yaw 0 looks north and -π/2 east.
  const spot = path.start(50, 0.1, -Math.PI / 2);
  close(spot.yaw, -Math.PI / 2);
  assert.ok(Math.abs(spot.z - 1) < m(5));
  assert.ok(!path.built(spot.x, spot.z));
  close(path.floorAt(spot.x, spot.z), KERB); // on the pavement
});

test("a distant view still finds a street, an empty map finds none", () => {
  const far = createWalkPath({ roads: [road([[20, 20], [21, 20]])], buildings: [] }, flat);
  assert.ok(far.start(-10, -10));
  assert.equal(createWalkPath({ roads: [], buildings: [] }, flat).start(0, 0), null);
});

test("models that the map does not list are obstacles too", () => {
  const path = createWalkPath({ roads: cross, buildings: [] }, flat, {
    solid: (_, x) => x > 1,
    covered: (x) => x > -0.1,
  });
  assert.ok(path.move({ x: 0.5, z: 0, floor: 0 }, 1, 0).x <= 1);
  assert.ok(path.start(0, 0).x <= -0.1);
});

test("a walk near the end of a lane does not start among the cars of the street it leads to", () => {
  const lane = road([[0, 0], [0, -1]], { w: 4 });
  const start = (roads) => createWalkPath({ roads, buildings: [] }, flat).start(0, 0);
  const spot = start([lane, road([[-2, 0], [2, 0]], { w: 7 })]);
  assert.ok(Math.abs(spot.z) * METRES > 3.5, `${spot.z * METRES} m from the middle of the street`);
  assert.ok(Math.hypot(spot.x, spot.z) * METRES < 10, "and yet near by");
  const only = start([lane]);
  close(Math.hypot(only.x, only.z), 0);
  // At the corner of two lanes nothing is in the way, as before.
  const corner = start([lane, road([[-2, 0], [2, 0]], { w: 4 })]);
  close(Math.hypot(corner.x, corner.z), 0);
  const far = start([lane, road([[-2, 0], [2, 0]], { w: 4 }), road([[-2, 0.3], [2, 0.3]], { w: 7 })]);
  close(Math.hypot(far.x, far.z), 0); // rather than on a pavement 45 m away
  // The pavement of a street runs on over the mouth of another one.
  const [a, b] = [road([[-2, 0], [2, 0]], { w: 7 }), road([[0, -2], [0, 2]], { w: 7 })];
  const beside = start([a, b]);
  for (const n of [beside.x, beside.z]) assert.ok(Math.abs(n) * METRES > 3.5);
});
