// The planters before shops and car parks, and the rows of the kitchen gardens.
import test from "node:test";
import assert from "node:assert/strict";
import { addCrops, addPlanters, addTubs } from "#engine/planters.js";

const unit = 150,
  vertical = 1.65 / unit;
/** Takes the corners and triangles of a mesh, in metres. */
function batchOf() {
  const at = [],
    normals = [],
    index = [];
  return { at, normals, index, push: (x, y, z, ...n) => (normals.push(n.slice(0, 3)), at.push([x * unit, y / vertical, z * unit]) - 1) };
}
/** Every triangle is of some size and faces the way that its corners tell. */
function sound({ at, normals, index }) {
  assert.ok(index.length && index.length % 3 === 0 && at.flat().every(Number.isFinite));
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at[index[i + k]]),
      [u, v] = [b, c].map((q) => q.map((n, k) => n - a[k])),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(n.reduce((sum, o, k) => sum + o * normals[index[i]][k], 0) > 1e-4, `triangle ${i / 3} faces away`);
  }
}
const line = (x0, z0, x1, z1) => [[x0 / unit, z0 / unit], [x1 / unit, z1 / unit]];
const options = { ground: () => 0, unit, vertical, compact: false, here: () => true, free: () => true };

test("a planter has a rim and shrubs in it, whichever way it runs", () => {
  for (const o of [line(0, 0, 6, 0), line(6, 0, 0, 0), line(0, 0, -3, 5)]) {
    const batch = batchOf(),
      { shrubs, covers, count } = addPlanters(batch, [o], options);
    assert.equal(count, 1);
    sound(batch);
    const top = Math.max(...batch.at.map((q) => q[1]));
    assert.ok(top > 0.4 && top < 0.7, `${top} m high`);
    assert.ok(shrubs.length >= 5);
    for (const [x, y, z] of shrubs) assert.ok(covers(x, z) && y / vertical > 0.3 && y / vertical < top);
    assert.ok(!covers(o[0][0], o[0][1] + 2 / unit) && covers(o[0][0], o[0][1] + 2 / unit, 1.5));
  }
});

test("a tub of stone stands level on its slope, with something growing in it", () => {
  for (const o of [line(0, 0, 1.9, 0), line(0, 0, 0, 0.72), line(3, 1, 1.5, 2)]) {
    const batch = batchOf(),
      level = (x) => x * 0.03 * 1.65,
      shrubs = addTubs(batch, [o], { level, unit, vertical });
    sound(batch);
    assert.ok(batch.index.length / 3 <= 30, "three blocks");
    const top = Math.max(...batch.at.map((q) => q[1]));
    // Its foot is nowhere above the ground.
    const foot = Math.min(...batch.at.map((q) => q[1]));
    assert.ok(batch.at.filter((q) => q[1] < foot + 1e-3).every(([x, y]) => y < level(x / unit) / vertical + 1e-6));
    assert.ok(shrubs.length >= 1);
    for (const [, y] of shrubs) assert.ok(y / vertical < top && y / vertical > top - 0.2);
  }
});

test("planters stand whole or not at all, and leave a way through", () => {
  const plan = (o, more) => addPlanters(batchOf(), [o], { ...options, ...more }).count;
  assert.equal(plan(line(0, 0, 2, 0)), 0, "too short");
  assert.equal(plan(line(0, 0, 6, 0), { free: (x) => x * unit < 5 }), 0, "something stands at one end");
  assert.equal(plan(line(0, 0, 6, 0), { ground: (x) => x * 0.4 }), 0, "steep");
  assert.equal(plan(line(0, 0, 6, 0), { here: () => false }), 0, "of another part of the map");
  assert.equal(plan(line(0, 0, 20, 0)), 3);
  assert.equal(plan(line(0, 0, 20, 0), { free: (x) => x * unit < 14 }), 2, "only one of them is in the way");
});

test("crops grow in rows within the edging of their garden, on a slope as well", () => {
  const p = [[0, 0], [12, 0], [12, 8], [0, 8]].map((q) => q.map((n) => n / unit)),
    garden = { p, box: [0, 12 / unit, 0, 8 / unit], kind: "crops", seed: 5 },
    ground = (x) => x * 0.1;
  const drawn = (compact) => {
    const batch = batchOf();
    addCrops(batch, [garden, { ...garden, kind: "flowers" }], { ...options, ground, compact });
    sound(batch);
    for (const [x, y, z] of batch.at) {
      assert.ok(x > -0.2 && x < 12.2 && z > -0.2 && z < 8.2);
      const over = y - ground(x / unit) / vertical;
      assert.ok(over > -0.5 && over < 1.6, `${over} m above the ground`);
    }
    return batch.index.length / 3;
  };
  const [near, phone] = [drawn(false), drawn(true)];
  assert.ok(near > 300 && near < 6000 && phone < near / 1.8, `${near} and ${phone} triangles`);
});
