import assert from "node:assert/strict";
import test from "node:test";
import { joined, mendAreas } from "#engine/area-cuts.js";
import { sizeOf } from "#engine/plan-geometry.js";
globalThis.window = { matchMedia: () => ({ matches: false }) };

const bound = (area, ring) => {
  const [xs, zs] = [0, 1].map((k) => ring.map((q) => q[k]));
  area.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return area;
};
const area = (kind, ...rings) => bound({ kind, rings }, rings[0]);
const square = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Woods on both sides of the line x = 5, which make it the border of a tile. */
const border = () => Array.from({ length: 6 }, (_, i) => [
  area("wood", square(4, 5, 10 + i, 10.8 + i)), area("wood", square(5, 6, 10 + i, 10.8 + i))]).flat();

test("a ground that a tile border cuts apart is one again", () => {
  const left = [[4.5, 1], [5, 1], [5, 2], [4.4, 2]],
    right = [[5, 2.005], [5, 1], [5.6, 1.1], [5.5, 2]]; // rounded, and it runs the other way
  for (const other of [right, [...right].reverse()]) {
    const areas = [area("pitch", left), ...border(), area("pitch", other), area("wood", other)];
    assert.equal(mendAreas(areas, ["pitch"], bound), 1);
    const [whole, ...more] = areas.filter(({ kind }) => kind === "pitch");
    assert.ok(!more.length && areas.length === 14, "nothing but the other half is gone");
    assert.deepEqual(whole.box, [4.4, 5.6, 1, 2]);
    assert.ok(Math.abs(sizeOf(whole.rings[0]) - sizeOf(left) - sizeOf(other)) < 0.01);
  }
});

test("four parts around the corner of a tile are one ground, courts side by side stay", () => {
  const across = Array.from({ length: 12 }, (_, i) => area("wood", square(10 + i, 10.8 + i, 3, 4)));
  const parts = [[4, 5, 2, 3], [5, 6, 3, 4], [5, 6, 2, 3], [4, 5, 3, 4]].map((o) => area("pitch", square(...o)));
  const areas = [...parts, ...border(), ...across];
  assert.equal(mendAreas(areas, ["pitch"], bound), 3);
  assert.ok(Math.abs(sizeOf(areas[0].rings[0]) - 4) < 1e-9);
  const courts = [area("pitch", square(7, 7.2, 1, 1.1)), area("pitch", square(7, 7.2, 1.1, 1.2)), ...border()];
  assert.equal(mendAreas(courts, ["pitch"], bound), 0);
});

test("a ground across two borders is one, however its parts are listed, and other kinds stay apart", () => {
  const next = Array.from({ length: 12 }, (_, i) => area("wood", square(6, 6.5, 10 + i, 10.8 + i)));
  const [a, b, c] = [[4, 5], [5, 6], [6, 7]].map(([x0, x1]) => square(x0, x1, 2, 3));
  for (const order of [[a, b, c], [a, c, b], [b, a, c], [c, a, b]]) {
    const areas = [...order.map((p) => area("school", p)), ...border(), ...next];
    assert.equal(mendAreas(areas, ["school"], bound), 2);
    assert.deepEqual(areas[0].box, [4, 7, 2, 3]);
  }
  const beside = [area("school", a), area("hospital", b), ...border()];
  assert.equal(mendAreas(beside, ["school", "hospital"], bound), 0);
});

test("a track that a border cuts in two places is a ring again", () => {
  // The left part is an outline with a hole, both of which end at the border; the right one is bent around it.
  const left = [[[4, 1], [5, 1], [5, 2], [4, 2]], [[4.2, 1.2], [4.2, 1.8], [5, 1.8], [5, 1.2]]],
    right = [[5, 1], [6, 1], [6, 2], [5, 2.005], [5, 1.8], [5.8, 1.8], [5.8, 1.2], [5, 1.195]];
  for (const swap of [false, true]) {
    const [p, q] = swap ? [[right], left] : [left, [right]],
      areas = [area("pitch", ...p), ...border(), area("pitch", ...q)];
    assert.equal(mendAreas(areas, ["wood", "pitch"], bound), 7, "and the six woods");
    const [{ rings }] = areas;
    assert.equal(rings.length, 2);
    assert.ok(Math.abs(sizeOf(rings[0]) - 2) < 0.01 && Math.abs(sizeOf(rings[1]) - 0.96) < 0.01);
    assert.ok(rings[1].every(([x, z]) => x > 4.1 && x < 5.9 && z > 1.1 && z < 1.9), "the hole");
  }
});

test("parts of different length join, and corners that only touch do not", () => {
  const rings = joined([square(4, 5, 1, 3)], [square(5, 6, 2, 4)], 0, 5);
  assert.equal(rings.length, 1);
  assert.ok(Math.abs(sizeOf(rings[0]) - 4) < 1e-9);
  assert.equal(joined([square(4, 5, 1, 2)], [square(5, 6, 2, 3)], 0, 5), null);
  assert.equal(joined([square(4, 5, 1, 2)], [square(4.2, 5, 1.2, 1.8)], 0, 5), null, "both on one side");
  const slit = [[4, 1], [6, 1], [6, 2], [5, 2], [5, 1.5], [5, 2], [4, 2]];
  assert.equal(joined([slit], [square(5, 6, 2, 3)], 0, 5), null, "one that runs back on itself");
});
