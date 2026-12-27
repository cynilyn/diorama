import assert from "node:assert/strict";
import { test } from "node:test";
import { boxOf } from "#engine/block-paving.js";
import { carParksOf, planPlaygrounds, tellAisles, tellGrounds } from "#engine/grounds.js";
const UNIT = 150;
/** A block of `w` by `d` metres around a point in metres. */
const block = (kind, x, z, w, d) => ({
  kind,
  rings: [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [(x + (i * w) / 2) / UNIT, (z + (j * d) / 2) / UNIT])],
});
const fact = (x, z, metres, value) => [x / UNIT, z / UNIT, metres, value];

test("a tag goes to the ground of its place, size and kind", () => {
  const field = block("pitch", 0, 0, 100, 60),
    court = block("pitch", 0, 2, 28, 15), // inside the field, around almost the same middle
    other = block("pitch", 200, 0, 28, 15),
    school = block("school", 0, 0, 100, 60);
  const told = tellGrounds([field, court, other, school], {
    pitches: [fact(1, 1, 430, "basketball"), fact(0.5, 0, 5900, "soccer"), fact(192, 0, 420, "tennis")],
    schools: [fact(2, 0, 6100, "1")],
  }, UNIT);
  assert.deepEqual([field.sport, court.sport, other.sport, school.level], ["soccer", "basketball", undefined, "1"]);
  assert.deepEqual(told, { sport: 2, level: 1, use: 0 });
  assert.equal(school.sport, undefined);
});

test("two grounds side by side each keep their own tag", () => {
  const a = block("pitch", 0, 0, 14, 7),
    b = block("pitch", 5, 0, 14, 7);
  tellGrounds([a, b], { pitches: [fact(4.5, 0, 98, "badminton"), fact(0.4, 0, 98, "volleyball")] }, UNIT);
  assert.deepEqual([a.sport, b.sport], ["volleyball", "badminton"]);
});

test("a tag of another size belongs to something else, and an outline takes one only", () => {
  const court = block("pitch", 0, 0, 28, 15);
  tellGrounds([court], { pitches: [fact(0, 0, 200, "tennis"), fact(0, 0, 900, "soccer")] }, UNIT);
  assert.equal(court.sport, undefined);
  const [a, b] = [block("pitch", 0, 0, 14, 7), block("pitch", 5, 0, 14, 7)];
  tellGrounds([a, b], { pitches: [fact(0.1, 0, 98, "badminton"), fact(0.2, 0, 98, "volleyball")] }, UNIT);
  assert.deepEqual([a.sport, b.sport], ["badminton", "volleyball"]);
});

test("a playground of which only the place is told gets a ground that is free", () => {
  const bound = (area, p) => Object.assign(area, { box: boxOf(p, 0.2) }),
    street = { kind: "minor", w: 6, p: [[-1, 0], [1, 0]], box: [-1.2, 1.2, -0.2, 0.2] },
    house = { p: block("", 60, 30, 30, 30).rings[0] },
    map = (more) => ({ areas: [], roads: [street], streams: [], buildings: [house], ...more }),
    at = (x, z) => [x / UNIT, z / UNIT],
    plan = (points, more) => planPlaygrounds(map(more), points, UNIT, bound);
  const [wide] = plan([at(0, 40)]);
  assert.equal(wide.kind, "playground");
  const [x0, x1, z0, z1] = boxOf(wide.rings[0]).map((n) => n * UNIT);
  assert.ok(x1 - x0 > 17 && x0 < 0 && x1 > 0 && z0 < 40 && z1 > 40, "the largest one, around the point");
  // Beside a street it steps back or is smaller, and inside of a house there is none.
  const [close] = plan([at(0, 9.5)]);
  assert.ok(boxOf(close.rings[0])[2] * UNIT >= 4.4);
  assert.equal(plan([at(60, 30)]).length, 0);
  // One that is drawn already, or two points of the same place, make no other.
  const own = bound(block("playground", 0, 70, 20, 12), block("", 0, 70, 20, 12).rings[0]);
  assert.equal(plan([at(0, 40)], { areas: [own] }).length, 0);
  assert.equal(plan([at(0, 40), at(4, 44)]).length, 1);
  assert.equal(plan([at(0, 40)], { areas: [bound(block("water", 0, 40, 60, 60), block("", 0, 40, 60, 60).rings[0])] }).length, 0);
});

test("a street inside of a car park is an aisle, and one that only passes by is not", () => {
  const road = (kind, ...points) => ({ kind, w: 6, p: points.map(([x, z]) => [x / UNIT, z / UNIT]) }),
    parks = [{ ring: block("", 0, 0, 80, 40).rings[0] }];
  const roads = [
    road("minor", [-42, 0], [30, 0], [30, 15]), road("minor", [-200, 0], [30, 0]), road("minor", [-50, 21], [50, 21]),
    road("secondary", [-30, 0], [30, 0]), { ...road("minor", [-30, 0], [30, 0]), bridge: true },
  ];
  assert.equal(tellAisles(roads, parks, 4), 1);
  assert.deepEqual(roads.map(({ kind, w }) => `${kind} ${w}`), ["service 4", "minor 6", "minor 6", "secondary 6", "minor 6"]);
  assert.equal(tellAisles(roads, [], 4), 0);
});

test("the steps of a car park lead around its outline", () => {
  const [{ form, ring }] = carParksOf({ parking: [["s", 1000, -2000, 500, 0, 0, 250, -500, 0]] });
  assert.equal(form, "s");
  assert.deepEqual(ring, [[1, -2], [1.5, -2], [1.5, -1.75], [1, -1.75]]);
  assert.deepEqual(carParksOf({}), []);
});
