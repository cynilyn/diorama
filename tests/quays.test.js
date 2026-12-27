// A made-up basin: land in the north, water south of z = 0, and a step of the quay at x = 60.
import test from "node:test";
import assert from "node:assert/strict";
import { inside } from "#engine/block-paving.js";
import { addFishingBoat, addQuays, moor, paintQuays, planQuays } from "#engine/quays.js";

const UNIT = 150;
const bound = (item, points, margin = 0) => {
  const [xs, zs] = [0, 1].map((k) => points.map((q) => q[k]));
  return Object.assign(item, { box: [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin] });
};
const m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const wet = (x, z) => z * UNIT > (x * UNIT < 60 ? 0 : 12);
const line = m([[0, 0], [60, 0], [60, 12], [130, 12]]);
const plan = (p = line, wide = 15) => planQuays([{ p, wide }], wet, UNIT, bound);
const kit = { unit: UNIT, vertical: 1.65 / UNIT, ground: (x, z) => Math.max(0, Math.min(2, -z * UNIT / 2)) * (1.65 / UNIT) };
const batch = () => ({
  points: [], index: [], blocks: [],
  push(...q) {
    return this.points.push(q.slice(0, 3)) - 1;
  },
  add(p, foot, top, metres, wall, roof, kind) {
    this.blocks.push({ p, foot, top, kind });
  },
});
const all = () => true;

test("the slab lies on the land, whichever way its line runs", () => {
  for (const p of [line, [...line].reverse()]) {
    const [{ pieces, apron }] = plan(p);
    for (const piece of pieces) {
      const middle = [0, 1].map((k) => piece.reduce((sum, q) => sum + q[k], 0) / 4);
      assert.ok(!wet(...middle), `${middle.map((n) => n * UNIT)}`);
    }
    assert.ok(inside([apron], m([[30, -10]])[0]) && !inside([apron], m([[30, -17]])[0]) && !inside([apron], m([[30, 2]])[0]));
  }
  assert.equal(planQuays([{ p: m([[0, 40], [50, 40]]), wide: 15 }], wet, UNIT, bound).length, 0, "water on both sides");
});

test("the slab is level, above the ground below it, and its wall reaches into the water", () => {
  const list = batch();
  addQuays(list, plan(), kit, all);
  const slabs = list.blocks.filter(({ foot }) => foot < 0);
  assert.equal(slabs.length, plan()[0].pieces.length);
  for (const { p, top } of slabs)
    for (const q of p) assert.ok(top > kit.ground(...q), "the ground comes through");
  // Each part of the map draws the pieces whose middle it holds.
  const [west, east] = [batch(), batch()];
  addQuays(west, plan(), kit, (x) => x * UNIT < 65);
  addQuays(east, plan(), kit, (x) => x * UNIT >= 65);
  assert.equal(west.blocks.length + east.blocks.length, list.blocks.length);
  assert.ok(west.blocks.length && east.blocks.length);
});

test("what stands on a quay is there in the close-up alone, on the slab", () => {
  const far = batch(), near = batch();
  addQuays(far, plan(), kit, all);
  addQuays(near, plan(), kit, all, true);
  assert.ok(near.blocks.length > far.blocks.length && near.points.length > 0 && !far.points.length);
  assert.ok(near.blocks.some(({ kind }) => kind === -3), "lamps");
  for (const { p, foot } of near.blocks) if (foot >= 0.02) assert.ok(p.every((q) => !wet(...q)), "over the water");
});

test("boats lie on the water beside the quay, clear of the piers and of each other", () => {
  const long = m([[-400, 0], [60, 0]]),
    pier = { p: m([[-100, 0], [-100, 25]]), wide: 3 };
  const quays = plan(long),
    boats = moor(quays, [pier], wet, UNIT);
  assert.ok(boats.length > 12, `${boats.length}`);
  for (const [i, { x, z, long: l }] of boats.entries()) {
    assert.ok(wet(x, z) && z * UNIT < 4, "beside the wall");
    assert.ok(Math.abs(x * UNIT + 100) > l / 2 + 1.5, "on the pier");
    for (const o of boats.slice(i + 1)) assert.ok(Math.abs(o.x - x) * UNIT > (o.long + l) / 2, "two in one place");
  }
  assert.deepEqual(moor(quays, [pier], wet, UNIT), boats, "always the same ones");
});

test("only the larger boats carry lamps, and a boat reaches below the water", () => {
  for (const [long, lamps] of [[10, 0], [14, 6]]) {
    const list = batch();
    addFishingBoat(list, 0, 1, 0, [1, 0], long, kit);
    assert.equal(list.blocks.filter(({ kind }) => kind === -3).length, lamps);
    assert.ok(Math.min(...list.blocks.map(({ foot }) => foot)) < 1);
    const xs = list.blocks.flatMap(({ p }) => p.map(([x]) => x * UNIT));
    assert.ok(Math.max(...xs) - Math.min(...xs) <= long + 0.01);
  }
});

test("only the quays in a rectangle are painted there", () => {
  let fills = 0;
  const ctx = { beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill: () => fills++ };
  paintQuays(ctx, plan(), [0, -0.1, 0.2, 0.2]);
  paintQuays(ctx, plan(), [3, 3, 1, 1]);
  assert.equal(fills, 1);
});
