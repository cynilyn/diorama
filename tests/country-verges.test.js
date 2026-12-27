// Grass in place of a pavement, beside the streets of an old European town where they lead through the fields.
import assert from "node:assert/strict";
import test from "node:test";
import { onVerge, paintVerges, planVerges, toVerge, vergesOf } from "#engine/country-verges.js";
import { makeWalkwayHeight, RISE } from "#engine/sidewalk-profile.js";
import { inside } from "#engine/block-paving.js";

const unit = 150,
  m = (list) => list.map((q) => q.map((n) => n / unit)),
  box = (x0, z0, x1, z1) => m([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]),
  street = (more = {}) => ({ kind: "tertiary", w: 9, p: m([[-200, 0], [-20, 0], [200, 0]]), ...more });
/** A road from west to east with houses north of its eastern half, and fields all around. */
function town(road, { crossings = [], stops = [] } = {}) {
  const areas = [{ kind: "farmland", rings: [box(-200, -100, 200, 100)] }, { kind: "residential", rings: [box(0, -60, 200, -2)] }],
    houses = [20, 50, 80, 110, 140, 170].map((x) => ({ p: box(x, -25, x + 12, -12) }));
  planVerges([road], { unit, inside, near: () => areas, houses: () => houses, crossings: m(crossings), stops: m(stops) });
  return road;
}
/** Whether two lists of stretches are the same to some metres. */
const close = (got, wanted, off = 8) => assert.ok(got.length === wanted.length && got.flat().every((n, i) => Math.abs(n - wanted.flat()[i]) <= off), JSON.stringify(got));

test("a street has a pavement before the houses, and grass at the fields across from them", () => {
  const { verges } = town(street());
  close(verges[1], [[0, 400]]);
  close(verges[-1], [[0, 200]], 16);
});

test("who gets off a bus or crosses the street does not step on grass", () => {
  const { verges } = town(street(), { stops: [[-100, 0]], crossings: [[60, 0]] });
  close(verges[1], [[0, 80], [120, 246], [274, 400]]);
});

test("a gap between two houses is no country", () => {
  const road = { kind: "minor", w: 6, p: m([[0, 0], [300, 0]]) },
    settled = (x) => x * unit < 140 || x * unit > 160;
  assert.equal(vergesOf(road, { unit, settled, paved: [] }), null);
});

test("grass goes around the end of a lane that leads nowhere, but not over the street that another one ends on", () => {
  const lane = { kind: "minor", w: 6, p: m([[0, 0], [100, 0]]) },
    other = { kind: "minor", w: 6, p: m([[0, -100], [0, 100]]) };
  planVerges([lane, other], { unit, inside, near: () => [], houses: () => [], crossings: [], stops: [] });
  assert.deepEqual(lane.blind, [lane.p[1]]);
  assert.deepEqual(other.blind, other.p);
});

test("bridges, footpaths and lanes without a pavement are left alone", () => {
  for (const more of [{ bridge: true }, { sunk: true }, { kind: "path", w: 2 }, { kind: "service", w: 4 }]) assert.equal(town(street(more)).verges, undefined);
});

test("the pavement comes down where the grass begins, and only at that side", () => {
  const road = town(street()),
    segments = [[-200, -20, 0], [-20, 200, 180]].map(([ax, bx, from]) => ({ road, kind: road.kind, w: road.w, ax, bx, az: 0, bz: 0, ux: 1, uz: 0, l: bx - ax, from })),
    height = makeWalkwayHeight(segments),
    at = (x, z) => height(x / unit, z / unit);
  assert.equal(at(100, 5.5), 0);
  assert.equal(at(-100, -5.5), 0);
  assert.ok(Math.abs(at(100, -5.5) - RISE) < 1e-9);
  assert.equal(onVerge(road, 1, 300), true);
  assert.equal(onVerge(road, -1, 300), false);
  assert.equal(toVerge(road, 1, 300), 0);
  assert.equal(toVerge({}, 1, 300), Infinity);
});

test("the grass is painted beside the carriageway, on the side that it belongs to", () => {
  const lines = [];
  paintVerges({ ...street(), verges: { 1: [[100, 300]], [-1]: [] } }, unit, (p, metres) => lines.push([p.map((q) => q.map((n) => Math.round(n * unit * 100) / 100)), metres]));
  assert.deepEqual(lines, [[[[-100, 5.75], [-20, 5.75], [-20, 5.75], [100, 5.75]], 3.5]]);
});
