// The mounds of a burial ground: where they lie, which way they look, and that they are whole.
import assert from "node:assert/strict";
import test from "node:test";
import { inside } from "#engine/block-paving.js";
import { addGraves, GRAVES, paintGraves, planGraves } from "#engine/graves.js";

const unit = 150,
  vertical = 1.65 / unit;
const area = (x, z, w, d, kind = "cemetery") => {
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [(x + (i * w) / 2) / unit, (z + (k * d) / 2) / unit]);
  return { kind, rings: [p], box: [p[0][0], p[1][0], p[0][1], p[2][1]] };
};
const plan = (areas, { ground = () => 0, free = () => true } = {}) => planGraves(areas, { unit, vertical, ground, free });

test("mounds lie in rows within a cemetery and nowhere else", () => {
  const [one, ...others] = plan([area(0, 0, 70, 56), area(200, 0, 70, 56, "grass")]);
  assert.equal(others.length, 0);
  assert.ok(one.list.length > 40 && one.list.length < 90, `${one.list.length}`);
  const far = one.list.flatMap((a, i) => one.list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z) * unit));
  assert.ok(Math.min(...far) > 5, "nobody lies on a neighbor");
  for (const { x, z, r } of one.list) for (const s of [-1, 1])
    assert.ok(inside(one.a.rings, [x + (s * r) / unit, z]) && inside(one.a.rings, [x, z + (s * r) / unit]));
});

test("they look down the slope, and south where there is none", () => {
  assert.deepEqual([plan([area(0, 0, 60, 60)])[0]].map(({ fx, fz }) => [fx, fz]), [[0, 1]]);
  const [east] = plan([area(0, 0, 60, 60)], { ground: (x) => -x * 0.3 * 1.65 });
  assert.ok(east.fx > 0.999 && Math.abs(east.fz) < 0.01);
  const turned = plan([area(0, 0, 60, 60)], { ground: (x, z) => (x + z) * 0.2 })[0];
  assert.ok(turned.fx < -0.7 && turned.fz < -0.7);
});

test("a path or a house among them stays free, and a vast ground does not grow without end", () => {
  const free = (x) => Math.abs(x) * unit > 6,
    [one] = plan([area(0, 0, 70, 56)], { free });
  assert.ok(one.list.length && one.list.every(({ x }) => Math.abs(x) * unit > 6 + 3));
  const huge = plan([area(0, 0, 400, 400), area(600, 0, 400, 400)]),
    count = huge.map(({ list }) => list.length);
  assert.ok(count[0] + count[1] < 1.1 * GRAVES && Math.min(...count) > 0.4 * GRAVES * 0.8, `${count}`);
});

test("each mound belongs to one chunk, is closed around its top and shows its outer side", () => {
  const graves = plan([area(0, 0, 70, 56)]),
    ground = (x, z) => 0.1 * x + 0.05 * z,
    build = (rect, compact) => {
      const out = { points: [], normals: [], index: [], blocks: 0, push(...q) { out.normals.push(q.slice(3, 6)); return out.points.push(q.slice(0, 3)) - 1; }, add(p, foot, top) { assert.ok(top > foot); out.blocks++; } };
      addGraves(out, graves, rect, { ground, unit, vertical, compact });
      return out;
    };
  const all = build([-1, -1, 2, 2]),
    halves = [build([-1, -1, 1, 2]), build([0, -1, 1, 2])];
  assert.equal(halves[0].points.length + halves[1].points.length, all.points.length);
  assert.ok(halves.every(({ points }) => points.length));
  assert.ok(all.blocks > graves[0].list.length, "a table each, and stones beside some");
  assert.ok(build([-1, -1, 2, 2], true).points.length < all.points.length * 0.7, "less on a phone");
  for (let i = 0; i < all.index.length; i += 3) {
    const [a, b, c] = all.index.slice(i, i + 3).map((k) => all.points[k]),
      [u, v] = [b, c].map((q) => q.map((n, k) => n - a[k])),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      own = all.normals[all.index[i]];
    assert.ok(n[0] * own[0] + n[1] * own[1] + n[2] * own[2] > 0, "a face turned inwards");
  }
});

test("the lawn covers what the ground was before, once per ground in view", () => {
  const fills = [],
    ctx = new Proxy({}, { get: (o, key) => o[key] ?? (key === "fill" ? () => fills.push(o.fillStyle) : () => {}), set: (o, key, value) => ((o[key] = value), true) }),
    graves = plan([area(0, 0, 70, 56)]);
  paintGraves(ctx, graves, [-1, -1, 2, 2], { unit, detailed: false });
  assert.equal(fills.length, 1);
  paintGraves(ctx, graves, [3, 3, 1, 1], { unit, detailed: true });
  assert.equal(fills.length, 1);
  paintGraves(ctx, graves, [-1, -1, 2, 2], { unit, detailed: true });
  assert.equal(fills.length, 2 + 2 * graves[0].list.length);
});
