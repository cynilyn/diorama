import assert from "node:assert/strict";
import test from "node:test";
import { addGreenhouse, addHoops, greenhouseYards, lengthwise, paintGreenhouseYards, tellGreenhouses } from "#engine/greenhouses.js";

const UNIT = 150;
/** An upright or turned box of so many metres around a place in metres. */
const house = (x, z, long, wide, turn = 0, more = {}) => {
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => {
    const [a, b] = [(s * long) / 2, (t * wide) / 2];
    return [(x + a * Math.cos(turn) - b * Math.sin(turn)) / UNIT, (z + a * Math.sin(turn) + b * Math.cos(turn)) / UNIT];
  });
  const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return { p, h: 10, type: 0, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2], ...more };
};
class Batch {
  points = [];
  normals = [];
  index = [];
  push(x, y, z, nx, ny, nz) {
    this.normals.push([nx, ny, nz]);
    return this.points.push([x, y, z]) - 1;
  }
}
const kit = { ground: (x) => x / 50, unit: UNIT, metre: 0.011, tone: (hex) => hex };

test("only what is long and slim with fields around it is a greenhouse", () => {
  const list = [
    house(0, 0, 60, 7, 0.4), house(100, 0, 60, 7), house(0, 100, 20, 12), house(0, 200, 60, 7, 0, { floors: 3 }), house(0, 300, 12, 3), house(0, 400, 60, 10.5),
    { ...house(0, 500, 60, 7), p: [[-30, -3.5], [30, -3.5], [30, 3.5], [20, 3.5], [20, -1], [-30, -1]].map(([x, z]) => [x / UNIT, (500 + z) / UNIT]) },
  ];
  tellGreenhouses(list, (x) => x * UNIT < 50, UNIT);
  assert.deepEqual(list.map((b) => Boolean(b.tunnel)), [true, false, false, false, false, false, false]);
  assert.equal(list[1].h, 10);
  assert.ok(list[0].h < 4);
});

test("a row of them is told by the one at its edge", () => {
  const row = [0, 9, 18, 27].map((z) => house(0, z, 60, 7)),
    aside = house(200, 0, 60, 7);
  tellGreenhouses([...row, aside], (x, z) => Math.abs(x * UNIT) < 60 && z * UNIT < -5, UNIT);
  assert.deepEqual([...row, aside].map((b) => Boolean(b.tunnel)), [true, true, true, true, false]);
});

test("what stands within one of them is the same thing seen twice, what is known better stays", () => {
  const list = [house(0, 0, 60, 7, 0.4), house(5, 2, 8, 5), house(0, 12, 8, 5), house(-5, -2, 8, 5, 0, { known: {} })];
  assert.deepEqual(tellGreenhouses(list, () => true, UNIT).map((b) => list.indexOf(b)), [0, 2, 3]);
  const plain = [house(100, 0, 20, 12)];
  assert.equal(tellGreenhouses(plain, () => true, UNIT), plain);
});

test("the longer way counts, even where a wall has a step", () => {
  const p = [[0, 0], [16, 0], [16, 7], [31, 7], [31, 14], [0, 14]].map(([x, z]) => [z / UNIT, x / UNIT]),
    { long, wide, u, v } = lengthwise(p, UNIT);
  assert.ok(Math.abs(long - 31) < 0.01 && Math.abs(wide - 14) < 0.01 && Math.abs(u) < 0.01 && Math.abs(Math.abs(v) - 1) < 0.01);
});

test("the film faces outwards, stands on the ground and is no higher than a tunnel", () => {
  for (const turn of [0, 0.7, 2.4]) {
    const b = house(30, 40, 50, 7, turn),
      batch = new Batch();
    tellGreenhouses([b], () => true, UNIT);
    addGreenhouse(batch, b, kit);
    addHoops(batch, b, kit);
    assert.ok(batch.index.length > 100);
    for (let i = 0; i < batch.index.length; i += 3) {
      const three = batch.index.slice(i, i + 3),
        [a, c, d] = three.map((n) => batch.points[n]),
        [p, q] = [c.map((v, k) => v - a[k]), d.map((v, k) => v - a[k])],
        face = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
        normal = [0, 1, 2].map((k) => three.reduce((sum, n) => sum + batch.normals[n][k], 0));
      assert.ok(face.reduce((sum, v, k) => sum + v * normal[k], 0) > 0, `turned ${turn}, triangle ${i / 3}`);
    }
    const over = batch.points.map(([x, y, z]) => (y - kit.ground(x, z)) / kit.metre);
    assert.ok(Math.max(...over) > 3 && Math.max(...over) < 3.3 && Math.min(...over) < 0 && Math.min(...over) > -0.6);
    assert.ok(batch.normals.every((n) => Math.abs(Math.hypot(...n) - 1) < 1e-6));
  }
});

test("those side by side share a yard of trodden earth, which covers what the field is painted with", () => {
  const row = [0, 9, 18].map((z) => house(0, z, 60, 7, 0.0)),
    list = [...row, house(200, 0, 60, 7), house(0, 80, 60, 7, 0.6), house(0, 160, 20, 12)];
  tellGreenhouses(list, () => true, UNIT);
  const yards = greenhouseYards(list, UNIT);
  assert.equal(yards.length, 3);
  assert.deepEqual(yards.map(({ rows }) => rows.length).sort(), [1, 1, 3]);
  for (const b of list.filter(({ tunnel }) => tunnel)) {
    const own = yards.some(({ x, z, u, v, s, t }) => b.p.every(([px, pz]) => {
      const [a, c] = [(px - x) * u + (pz - z) * v, (pz - z) * u - (px - x) * v];
      return a > s[0] + 3.9 / UNIT && a < s[1] - 3.9 / UNIT && c > t[0] + 1.5 / UNIT && c < t[1] - 1.5 / UNIT;
    }));
    assert.ok(own, "with room to walk around it");
  }
  // Only what is within the rectangle is painted, and from afar without the wear.
  const field = { rings: [[[-9, -9], [9, -9], [9, 9], [-9, 9]]] },
    count = (rect, detailed, fields = () => [field]) => {
      let [n, clipped] = [0, false];
      const ctx = {
        beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, save() {}, clip: () => (clipped = true), restore: () => (clipped = false),
        fill() {
          assert.ok(clipped, "it stays within its field");
          n++;
        },
      };
      paintGreenhouseYards(ctx, yards, rect.map((v) => v / UNIT), { unit: UNIT, detailed, fields });
      return n;
    };
  assert.equal(count([-1000, -1000, 2000, 2000], false, () => []), 0);
  assert.equal(count([-1000, -1000, 2000, 2000], false), 6); // the rim and the yard of each
  assert.ok(count([-1000, -1000, 2000, 2000], true) >= 9);
  assert.equal(count([400, 400, 50, 50], true), 0);
});
