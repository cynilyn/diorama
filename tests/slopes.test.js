import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, inside } from "#maker/geometry.mjs";
import { outlinesOf, steepParts, TILLED } from "#maker/slopes.mjs";

const square = (r, x = 0, z = 0) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];

test("an outline goes round what is above 0, and tells its holes", () => {
  const n = 21,
    ring = outlinesOf((i, j) => { const d = Math.hypot(i - 10, j - 10); return d > 3 && d < 8 ? 1 : -1; }, n);
  assert.equal(ring.length, 1);
  assert.ok(Math.abs(Math.abs(areaOf(ring[0].ring)) - Math.PI * 64) < 25, `${areaOf(ring[0].ring)}`);
  assert.ok(ring[0].holes.length === 1 && inside(ring[0].holes[0], [10, 10]));
  // The flat top of a hill in steps is a hole of the slope around it, and not of the one further out.
  const steps = outlinesOf((i, j) => { const d = Math.hypot(i - 20, j - 20); return (d > 4 && d < 9) || (d > 13 && d < 18) ? 1 : -1; }, 41);
  assert.deepEqual(steps.map(({ holes }) => holes.length), [1, 1]);
  assert.ok(!steps.some(({ ring, holes }) => [ring, ...holes].filter((p) => inside(p, [20, 20])).length % 2));
  // What reaches the border of the grid is closed along it.
  assert.equal(outlinesOf(() => 1, 5).length, 1);
  assert.equal(outlinesOf(() => -1, 5).length, 0);
});

test("fields on a hillside become a meadow, but for what else lies there", () => {
  const hill = ([x, z]) => 30 * Math.exp(-((x / 50) ** 2) - (z / 50) ** 2),
    field = [square(150)];
  const [{ ring: meadow }, ...more] = steepParts(field, [], hill, 150);
  assert.equal(more.length, 0);
  assert.ok(inside(meadow, [40, 0]) && !inside(meadow, [140, 0]), "around the hill, and not in the plain");
  assert.ok(meadow.flat().every((n) => Math.abs(n) <= 150));
  assert.deepEqual(steepParts(field, [], () => 3, 150), []);
  assert.deepEqual(steepParts([], [], hill, 150), []);
  // Dry fields are ploughed where a paddy would run out, but not at any slope.
  const gentle = ([x, z]) => hill([x, z]) / 4;
  assert.ok(steepParts(field, [], gentle, 150, TILLED.korean).length === 1 && steepParts(field, [], gentle, 150, TILLED.european).length === 0);
  assert.equal(steepParts(field, [], hill, 150, TILLED.european).length, 1);
  // A burial ground that covers the slope keeps it, and nothing grows beyond the edge of the field.
  assert.deepEqual(steepParts(field, [square(120)], hill, 150), []);
  const [kept] = steepParts(field, [square(12, 40)], hill, 150);
  assert.ok(kept.holes.some((hole) => inside(hole, [40, 0])), "a small one is left out within it");
  for (const { ring } of steepParts([square(30, 60)], [], hill, 150)) for (const [x, z] of ring) assert.ok(x > 28 && x < 92 && Math.abs(z) < 32, `${x} ${z}`);
});
