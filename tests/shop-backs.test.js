import assert from "node:assert/strict";
import test from "node:test";
import { BACKS, BACKS_CAP, addBacks, planBacks } from "#engine/shop-backs.js";

const unit = 150,
  vertical = 1.65 / unit;
/** Walls of `length` metres along the x axis that look to the north, 40 m apart. */
const walls = (use, { count = 60, length = 24, clear = () => true } = {}) => Array.from({ length: count }, (_, i) => ({
  a: [(i % 8) * 0.31, i * 0.27], ux: 1, uz: 0, nx: 0, nz: -1, length, use, clear,
}));
const plan = (use, options = {}) => planBacks(walls(use, options), { unit, free: options.free ?? (() => true) });
const batchOf = () => {
  const batch = { position: [], push(...v) { batch.position.push(...v.slice(0, 3)); return batch.position.length / 3 - 1; }, triangles() {}, index: [] };
  return batch;
};

test("a blind wall of a shop gets its stores, a window only what is parked there, a house neither crates nor kegs", () => {
  const kinds = (use) => new Set(plan(use).map(({ kind }) => kind));
  assert.deepEqual([...kinds("shop")].sort(), Object.keys(BACKS).sort());
  assert.deepEqual([...kinds("window")].sort(), ["barrow", "scooter"]);
  assert.deepEqual([...kinds("house")].sort(), ["barrow", "bins", "gas", "scooter"]);
  assert(plan("window").length < plan("shop").length / 2);
});

test("they keep off the corners, off each other and off what is on the wall", () => {
  const door = [10, 12],
    clear = (s, half) => s + half < door[0] || s - half > door[1],
    placed = plan("shop", { clear });
  assert(placed.length > 60);
  for (const { kind, s, wall } of placed) {
    const half = BACKS[kind][0] / 2;
    assert(s - half > 0.89 && s + half < wall.length - 0.89, `${kind} at ${s}`);
    assert(clear(s, half), `${kind} before the door`);
    const next = placed.find((o) => o.wall === wall && o.s > s);
    if (next) assert(next.s - s > half + BACKS[next.kind][0] / 2 && next.kind !== kind, `${kind} and ${next.kind}`);
  }
  assert.equal(plan("shop", { length: 3 }).length, 0);
  assert.equal(plan("shop", { free: () => false }).length, 0);
});

test("whoever goes by has room between it and the next house", () => {
  const wide = (metres) => planBacks(walls("house"), { unit, free: () => true, built: (x, z) => walls("house").some(({ a }) => Math.abs((z - a[1]) * unit + metres) < 0.3) });
  assert.equal(wide(1.6).filter(({ kind }) => BACKS[kind][1] < 0.76 && BACKS[kind][1] > 0.45).length, 0);
  assert(wide(5).length > 10);
});

test("the same walls always get the same things", () => {
  const short = (list) => list.map(({ kind, s, n }) => [kind, s, n]);
  assert.deepEqual(short(plan("shop")), short(plan("shop")));
});

test("nothing stands on a hill, and a chunk stays within its budget", () => {
  const draw = (level, count) => {
    const batch = batchOf(),
      drawn = addBacks(batch, plan("shop", { count }).map((o) => ({ ...o, wall: { ...o.wall, foot: 0 } })), { unit, vertical, level });
    return { batch, drawn };
  };
  assert.equal(draw((x) => x * 0.5, 10).drawn.length, 0);
  const { batch, drawn } = draw(() => 0, 200);
  assert(drawn.length > 10 && drawn.every(({ x, z, radius }) => Number.isFinite(x + z) && radius > 0.5));
  assert(batch.position.length / 3 < BACKS_CAP * 1.15, `${batch.position.length / 3}`);
  // Thinned out evenly: the last walls have as many as the first.
  const ends = [0, 1].map((k) => drawn.filter(({ z }) => (z > 100 * 0.27) === Boolean(k)).length);
  assert(Math.min(...ends) > Math.max(...ends) * 0.7, `${ends}`);
  assert(batch.position.every(Number.isFinite));
});
