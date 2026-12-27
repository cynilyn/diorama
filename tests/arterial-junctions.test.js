// Lines, crossings and kerbs where narrow streets join a main road, also at an angle.
import test from "node:test";
import assert from "node:assert/strict";
import { layRoad } from "#engine/road-paint.js";

const { createStreetIndex } = await import("#engine/regional-streets.js");

const METRES = 150;
const MIDDLE = 0, // layers of road-paint.js
  KERB = 3,
  PAVEMENT = 4;
// Everything below is in metres; the map wants units.
const units = (q) => q.map((n) => n / METRES);
const road = (kind, w, ...points) => ({ kind, w, p: points.map(units) });
const main = (w = 12) => road("secondary", w, [-150, 0], [150, 0]);
const indexOf = (...roads) => createStreetIndex({ roads, buildings: [] }, () => 0);

/** The strips of the first road, with places in metres from its start. */
function strips(roads, crossings = []) {
  const index = indexOf(...roads),
    drawn = [];
  layRoad(index, index.segments(roads[0])[0], crossings.map(units), false,
    (layer, tone, base, from, to, t) => drawn.push({ layer, from, to, t }));
  return (layer, side) =>
    drawn
      .filter((o) => o.layer === layer && Math.sign(o.t) === side)
      .map(({ from, to }) => [from + 0, to + 0]) // -0 becomes 0, which deepEqual tells apart
      .sort((a, b) => a[0] - b[0]);
}

test("both middle lines end at the same place where a street joins at an angle", () => {
  const drawn = strips([main(), road("minor", 6, [0, 0], [60, 60])]);
  const left = drawn(MIDDLE, -1);
  assert.equal(left.length, 2, "The junction opens the lines once");
  assert.deepEqual(left, drawn(MIDDLE, 1));
});

test("only a crossing of the road itself opens its middle lines", () => {
  const roads = [main(), road("minor", 5, [0, 0], [0, 80])];
  assert.equal(strips(roads, [[0, 7]])(MIDDLE, 1).length, 1);
  assert.equal(strips(roads, [[40, 0]])(MIDDLE, 1).length, 2);
});

test("no dab of paint is left between two openings", () => {
  // Their openings leave 2 m between them.
  const drawn = strips([main(), road("minor", 6, [0, 0], [0, 80]), road("minor", 6, [16, 0], [16, 80])]);
  for (const side of [-1, 1]) assert.equal(drawn(MIDDLE, side).length, 2);
});

test("no kerb stands without its pavement between two mouths", () => {
  const between = (gap) => {
    const drawn = strips([
      main(), road("minor", 6, [0, 0], [0, 80]), road("minor", 6, [6 + gap, 0], [6 + gap, 80]),
    ]);
    return [KERB, PAVEMENT].map((layer) => drawn(layer, 1).length);
  };
  assert.deepEqual(between(1.5), [2, 2]);
  assert.deepEqual(between(5), [3, 3]);
});

test("a street that joins at an angle keeps a straight end, and a bend its bisector", () => {
  const roads = [
    road("secondary", 12, [-150, 0], [0, 0]),
    road("secondary", 12, [0, 0], [150, 0]),
    road("tertiary", 9, [0, 0], [100, 100]),
  ];
  const index = indexOf(...roads);
  assert.equal(Math.abs(index.segments(roads[2])[0].miter[0]), 0);
  const parts = [road("secondary", 12, [-150, 0], [0, 0]), road("secondary", 12, [0, 0], [100, 100])],
    bend = indexOf(...parts);
  const [before, after] = parts.map((part) => bend.segments(part)[0]);
  assert.ok(Math.abs(before.miter[1]) > 0.3);
  assert.ok(Math.abs(before.miter[1] + after.miter[0]) < 1e-9, "Both meet on one line");
});
