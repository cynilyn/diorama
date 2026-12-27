// A made-up breakwater: land 30 m wide and 400 m long with a harbour in the south and the sea in the north.
import test from "node:test";
import assert from "node:assert/strict";
import { inside } from "#engine/block-paving.js";
import { addPiers, addSeaWalls, addTetrapods, paintBreakwaters, planBreakwaters } from "#engine/harbour.js";

const UNIT = 150;
const bound = (item, points, margin = 0.2) => {
  const [xs, zs] = [0, 1].map((k) => points.map((q) => q[k]));
  return Object.assign(item, { box: [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin] });
};
const m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
/** Land from x = 0 on, from 20 m north to 10 m south of the way, and beyond a harbour of 200 m. */
const wet = (x, z) => {
  const [a, b] = [x * UNIT, z * UNIT];
  return a < 0 || a > 3000 ? a > -2000 : b < -20 || (b > 10 && b < 210 && a < 400);
};
const way = { p: m([[600, 0], [300, 0], [22, 0]]) },
  light = { x: 15 / UNIT, z: 0 };
const kit = { ground: () => 1, unit: UNIT, vertical: 1.65 / UNIT };
const batch = () => ({
  points: [], normals: [], index: [], blocks: [],
  push(...q) {
    this.normals.push(q.slice(3, 6));
    return this.points.push(q.slice(0, 3)) - 1;
  },
  add(p, foot, top) {
    this.blocks.push({ p, foot, top });
  },
});
const plan = (lights = [light], ways = [way]) => planBreakwaters(lights, ways, wet, UNIT, bound);

test("a strip between two waters that leads to a lighthouse is a breakwater", () => {
  const [one, ...others] = plan();
  assert.equal(others.length, 0);
  const xs = one.p.map(([x]) => x * UNIT);
  assert.ok(Math.min(...xs) < 23 && Math.max(...xs) > 385 && Math.max(...xs) < 412, "it ends where the harbour does");
  assert.equal(plan([{ x: 11, z: 0 }]).length, 0, "too far from the lighthouse");
  // A path goes on past the light to a strip between two lakes, 700 m away.
  const lakes = (x, z) => wet(x, z) || (x * UNIT > 700 && x * UNIT < 880 && Math.abs(z * UNIT) > 12 && Math.abs(z * UNIT) < 300),
    path = { p: m([[950, 0], [22, 0]]) };
  const both = planBreakwaters([light], [path], lakes, UNIT, bound);
  assert.equal(both.length, 1);
  assert.ok(both[0].p.every(([x]) => x * UNIT < 412), "only what leads to the light");
  assert.equal(planBreakwaters([{ x: 870 / UNIT, z: 0 }], [path], lakes, UNIT, bound).length, 1, "a light of its own");
  // Two lakes that go on and on.
  const [long] = planBreakwaters([light], [{ p: m([[2500, 0], [22, 0]]) }], (x, z) => Math.abs(z * UNIT) > 12 || x < 0, UNIT, bound),
    end = Math.max(...long.p.map(([x]) => x * UNIT));
  assert.ok(end > 850 && end < 930, `${end}`);
  assert.equal(plan([light], [{ p: m([[900, 0], [600, 0]]) }]).length, 0, "land on one side");
});

test("its slope faces the open sea and goes around the head", () => {
  const [{ slope, ring, wall, blocks, quay: [quay, wide], deck }] = plan();
  const [in_, out] = [m([[200, 5]])[0], m([[200, -14]])[0]];
  assert.ok(!inside([slope], in_) && inside([slope], out));
  assert.ok(inside([ring], in_) && inside([ring], out));
  assert.ok(inside([slope], m([[3, 0]])[0]), "the head");
  assert.ok(!inside([slope], m([[20, 0]])[0]), "but not where the lighthouse stands");
  assert.ok(wall.length > 60);
  // Close together, in more than one layer, and down into the water, but nowhere else on the land.
  assert.ok(blocks.length > 700 && blocks.length < 1300, `${blocks.length}`);
  assert.ok(blocks.filter(({ up }) => up > 0).length > 100);
  let sunk = 0;
  for (const { x, z } of blocks) {
    if (!inside([slope], [x, z])) sunk++;
    assert.ok(inside([slope], [x, z]) || wet(x, z), `${x * UNIT}, ${z * UNIT}`);
    assert.ok(z * UNIT > -28 && x * UNIT > -8, "far out at sea");
  }
  assert.ok(sunk > 60, `${sunk} in the water`);
  for (const [i, a] of blocks.entries()) for (const b of blocks.slice(i + 1))
    if (a.up > 0 === b.up > 0) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) * UNIT > 2.1, "one in the other");
  // The wall of the harbour is straight although the shore is known to a metre only, and the way stays free.
  assert.ok(quay.length < 4 && quay.every(([, z]) => z * UNIT > 9 && z * UNIT < 12), JSON.stringify(quay));
  assert.ok(wide > 4 && wide <= 5.5 && inside([deck], in_) && !inside([deck], out));
});

test("the side of the sea does not depend on the way it is told", () => {
  const [{ slope }] = plan([light], [{ p: [...way.p].reverse() }]);
  assert.ok(!inside([slope], m([[200, 5]])[0]) && inside([slope], m([[200, -14]])[0]));
});

test("each part of the map draws its own blocks", () => {
  const list = plan(),
    [all, left, right] = [batch(), batch(), batch()];
  addTetrapods(all, list, [-1, -1, 9, 2], kit);
  addTetrapods(left, list, [-1, -1, 2, 2], kit);
  addTetrapods(right, list, [1, -1, 7, 2], kit);
  assert.equal(all.index.length, left.index.length + right.index.length);
  assert.ok(left.index.length && right.index.length);
  // Four legs of 16 triangles each, without those that point down.
  const legs = all.index.length / 3 / 16 / list[0].blocks.length;
  assert.ok(legs > 3.3 && legs < 4, `${legs}`);
  // As high as they are wide, and two on top of each other, although all else is drawn higher than it is.
  const heights = all.points.map(([, y]) => (y - 1) * UNIT);
  assert.ok(Math.max(...heights) < 5 && Math.min(...heights) > -3);
  const walls = batch();
  addSeaWalls(walls, list, [-1, -1, 9, 2], kit);
  assert.equal(walls.index.length / 3, (list[0].wall.length - 1) * 2 * 10);
  for (let i = 0; i < walls.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => walls.points[walls.index[i + k]]),
      n = walls.normals[walls.index[i]],
      [p, q] = [b, c].map((o) => o.map((v, k) => v - a[k]));
    assert.ok(n[0] * (p[1] * q[2] - p[2] * q[1]) + n[1] * (p[2] * q[0] - p[0] * q[2]) + n[2] * (p[0] * q[1] - p[1] * q[0]) > 0, "a face that looks inwards");
  }
});

test("paint stays off what is out of sight", () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (o, key) => (...args) => calls.push([key, args]), set: () => true });
  paintBreakwaters(ctx, plan(), [10, 10, 2, 2], { unit: UNIT, detailed: true });
  assert.equal(calls.filter(([key]) => key === "fill").length, 0);
  paintBreakwaters(ctx, plan(), [0, -1, 2, 2], { unit: UNIT, detailed: true });
  assert.equal(calls.filter(([key]) => key === "fill").length, 2);
});

test("boats lie beside the fingers of a pier, not across it", () => {
  const pier = { p: m([[0, 0], [120, 0]]), wide: 2.4 },
    fingers = Array.from({ length: 12 }, (_, i) => ({ p: m([[4 + 9 * i, -5], [4 + 9 * i, 5]]), wide: 1 }));
  const only = batch();
  addPiers(only, [pier], kit, () => true);
  assert.equal(only.blocks.length, 1, "the pier itself");
  const b = batch();
  addPiers(b, fingers, kit, () => true);
  const hulls = b.blocks.filter(({ p }) => p.length === 7);
  assert.ok(hulls.length > 12 && hulls.length <= 24, `${hulls.length}`);
  for (const { p } of hulls) {
    const xs = p.map(([x]) => x * UNIT);
    assert.ok(Math.max(...xs) - Math.min(...xs) < 4, "along the finger");
    for (const { p: f } of fingers) assert.ok(Math.min(...xs) > f[0][0] * UNIT + 0.4 || Math.max(...xs) < f[0][0] * UNIT - 0.4);
  }
  addPiers(only, fingers, kit, () => false);
  assert.equal(only.blocks.length, 1);
  // A quay with an outline of its own is drawn by one part of the map, however many it reaches into.
  const quay = { p: m([[-20, 0], [20, 0], [20, 8], [-20, 8]]), wide: 0 },
    parts = batch();
  for (const side of [-1, 1]) addPiers(parts, [quay], kit, (x) => Math.sign(x) === side);
  assert.equal(parts.blocks.length, 1);
});

test("the walls of a breakwater that bends go on along the water, and never back over themselves", () => {
  // The harbour lies within the bend: 10 m of concrete to it, first along z, then along x. The path sways.
  const land = m([[236, 150], [238, 236], [226, 246], [60, 248], [60, 267], [234, 266], [258, 246], [258, 150]]),
    bent = { p: m([[248, 170], [249, 223], [249.2, 232.4], [248.2, 238.4], [249.3, 248.2], [248.5, 251.9], [246.7, 252.9], [232, 256], [66, 257]]) },
    dry = (x, z) => inside([land], [x, z]) || z * UNIT < 150;
  const [{ quay: [quay], deck, ring }] = planBreakwaters([{ x: 69 / UNIT, z: 257 / UNIT }], [bent], (x, z) => !dry(x, z), UNIT, bound);
  const crosses = ([a, b], [c, d]) => {
    const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  };
  for (const [name, line] of Object.entries({ quay, deck, ring })) {
    const sides = line.slice(1).map((q, i) => [line[i], q]);
    sides.forEach((a, i) => sides.slice(i + 2).forEach((b) => assert.ok(!crosses(a, b), `${name} crosses itself`)));
  }
  // Every place along the quay is at the water: dry 2.5 m behind it, wet 2.5 m before it.
  for (let i = 1; i < quay.length; i++) {
    const [a, b] = [quay[i - 1], quay[i]],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    for (let s = 3 / UNIT; s < l - 3 / UNIT; s += 2 / UNIT) {
      const at = (off) => [a[0] + u * s - (v * off) / UNIT, a[1] + v * s + (u * off) / UNIT];
      assert.notEqual(dry(...at(2.5)), dry(...at(-2.5)), at(0).map((k) => (k * UNIT).toFixed(1)).join());
    }
  }
});
