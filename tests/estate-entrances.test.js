import test from "node:test";
import assert from "node:assert/strict";
import { planEstateEntrances } from "#engine/estate-entrances.js";

const METRES = 150;
const units = (points) => points.map((q) => q.map((n) => n / METRES));
const boxed = (o, points) => {
  const xs = points.map(([x]) => x),
    zs = points.map(([, z]) => z);
  return { ...o, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const square = (x0, z0, x1, z1) => units([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
const road = (kind, w, points, more = {}) => {
  const p = units(points);
  return boxed({ kind, w, bridge: false, p, ...more }, p);
};
const tower = (x, z) => {
  const p = square(x - 12, z - 7, x + 12, z + 7);
  return boxed({ h: 70, type: 1, p }, p);
};
/** An estate of 160 x 120 m north of a street, with three towers at its far side. */
function estate({ roads = [], towers = [[-50, -90], [0, -90], [50, -90]], areas = [] } = {}) {
  const ring = square(-80, -120, 80, -10);
  return {
    areas: [boxed({ kind: "residential", rings: [ring] }, ring), ...areas],
    roads: [road("tertiary", 9, [[-300, 0], [300, 0]]), ...roads],
    buildings: towers.map((q) => tower(...q)),
    streams: [],
  };
}
const metres = ([x, z]) => [x * METRES, z * METRES];

test("an estate without a mapped way in gets a drive and a turning circle", () => {
  const map = estate(),
    [drive, circle, ...rest] = planEstateEntrances(map, units([[20, 0]]));
  assert.equal(rest.length, 0);
  assert.ok(drive.estimated && circle.estimated && drive.kind === "service");
  const [from, to] = drive.p.map(metres);
  assert.ok(Math.abs(from[1]) < 1e-6, "it leaves the street");
  assert.ok(to[1] < -20 && Math.abs(to[0] - from[0]) < 1e-6, "straight into the estate");
  const away = Math.abs(from[0] - 20);
  assert.ok(away > 11 && away < 25, `${away} m beside the crossing, not on it`);
  // Everything stays clear of the towers.
  for (const [x, z] of [drive, circle].flatMap(({ p }) => p.map(metres))) {
    assert.ok(z > -83 + 5 && Math.abs(x) < 80, `${x}, ${z}`);
  }
  assert.deepEqual(circle.p[0].map((n) => n.toFixed(6)), circle.p.at(-1).map((n) => n.toFixed(6)));
});

test("what is mapped stays the only way in", () => {
  const lane = road("service", 4, [[-60, 0], [-60, -40]]);
  assert.deepEqual(planEstateEntrances(estate({ roads: [lane] })), []);
  // A footpath is no way in for cars.
  assert.equal(planEstateEntrances(estate({ roads: [road("path", 2, [[-60, 0], [-60, -40]])] })).length, 2);
});

test("small groups of houses, and estates without room or street, stay as they are", () => {
  assert.deepEqual(planEstateEntrances(estate({ towers: [[0, -90], [50, -90]] })), []);
  const wall = [-65, -40, -15, 10, 35, 60].map((x) => [x, -20]);
  assert.deepEqual(planEstateEntrances(estate({ towers: wall })), [], "towers along the whole street");
  const rail = road("rail", 5, [[-300, -5], [300, -5]]);
  assert.deepEqual(planEstateEntrances(estate({ roads: [rail] })), [], "tracks before the estate");
  const fast = estate();
  fast.roads = [road("motorway", 16, [[-300, 0], [300, 0]])];
  assert.deepEqual(planEstateEntrances(fast), []);
});

test("a drive keeps away from corners and playgrounds", () => {
  const ring = square(-40, -60, 40, -12),
    ground = boxed({ kind: "playground", rings: [ring] }, ring);
  const side = road("minor", 6, [[70, 0], [70, 100]]);
  const [drive] = planEstateEntrances(estate({ areas: [ground], roads: [side] }));
  const [[x]] = drive.p.map(metres);
  assert.ok(x < -48, `${x}`);
});
