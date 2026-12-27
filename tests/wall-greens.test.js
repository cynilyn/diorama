import assert from "node:assert/strict";
import test from "node:test";
import { planWallGreens, thinned } from "#engine/wall-greens.js";

const unit = 150,
  vertical = 1.65 / unit,
  m = 1 / unit,
  ground = () => 0;
/** A square yard of 12 m, `high` metres above the ground, with its steps in the middle of the first edge. */
function terrace(x, z, high, { way = null, deep = 3 } = {}) {
  const ring = [[0, 0], [12, 0], [12, 12], [0, 12]].map(([u, v]) => [(x + u) * m, (z + v) * m]),
    edges = ring.map((a, i) => {
      const b = ring[(i + 1) % 4],
        [ux, uz] = [(b[0] - a[0]) / (12 * m), (b[1] - a[1]) / (12 * m)];
      return { a, ux, uz, nx: uz, nz: -ux, l: 12, at: (s, out) => [a[0] + (s * ux + out * uz) / unit, a[1] + (s * uz - out * ux) / unit] };
    });
  return { ring, edges, sides: ring.map(() => ({ deep })), level: high * vertical, way, x, z };
}
const within = (o, x, z, by = 0) => x * unit > o.x - by && x * unit < o.x + 12 + by && z * unit > o.z - by && z * unit < o.z + 12 + by,
  index = (list) => ({ at: (x, z) => list.find((o) => within(o, x, z)) }),
  many = (high, options) => Array.from({ length: 12 }, (_, i) => terrace(i * 40, i * 7, high, options)),
  plan = (list, free = () => true, compact = false) => planWallGreens(list, index(list), { ground, unit, vertical, free, compact }),
  /** Those that hang on a wall, and not on the ground. */
  hanging = ({ shrubs }) => shrubs.filter(([, y]) => y > 0.3 * vertical);

test("all that grows is at a wall: creepers on it, and beds within a metre of it", () => {
  const list = many(2.5),
    greens = plan(list);
  assert(hanging(greens).length > 50 && greens.rings.length > 8);
  for (const [x, z] of [...greens.rings.flat(), ...greens.shrubs.map(([u, , v]) => [u, v])]) {
    const o = list.find((t) => within(t, x, z, 1));
    assert(o && !within(o, x, z, -0.3), `${x * unit}, ${z * unit}`);
  }
  for (const [, y] of greens.shrubs) assert(y > -0.2 * vertical && y < 2.7 * vertical, `${y / vertical}`);
});

test("creepers need a wall, a house or a terrace next to it has none, and the steps stay clear", () => {
  assert.equal(hanging(plan(many(0.8))).length, 0);
  assert.equal(plan(many(2.5, { deep: 0.4 })).shrubs.length, 0);
  const way = { edge: 0, hole: [5, 6.2, 2] },
    list = many(2.5, { way });
  for (const [x, , z] of plan(list).shrubs) {
    const o = list.find((t) => within(t, x, z, 1)),
      [s, out] = [x * unit - o.x, z * unit - o.z];
    assert(out > 0.3 || s < 4.7 || s > 6.5, `${s}`);
  }
  const pair = [terrace(0, 0, 2.5), terrace(12.2, 0, 2.5)];
  for (const [x, , z] of plan(pair).shrubs) assert(z * unit < 0.3 || z * unit > 11.7 || x * unit < 11.7 || x * unit > 12.5, `${x * unit}, ${z * unit}`);
});

test("a bed ends where somebody passes and leaves room before a house, and its shrubs sit on the slope", () => {
  const list = many(2.5),
    door = (x, z) => list.some((o) => z * unit < o.z && Math.abs(x * unit - o.x - 6) < 1.5),
    rings = plan(list, (x, z) => !door(x, z)).rings;
  for (const [x, z] of rings.flat()) assert(!list.some((o) => z * unit < o.z - 0.05 && Math.abs(x * unit - o.x - 6) < 1), `${x * unit}, ${z * unit}`);
  assert(rings.length > plan(list).rings.length, "in two parts");
  for (const ring of rings) assert(Math.hypot(ring[0][0] - ring[ring.length / 2 - 1][0], ring[0][1] - ring[ring.length / 2 - 1][1]) * unit > 1.7);
  const asked = new Set();
  plan(list, (x, z, metres, house) => asked.add(`${metres} ${house}`));
  assert([...asked].some((o) => Number(o.split(" ")[1]) >= 1.2));
  const slope = (x) => x * 0.02,
    low = planWallGreens([terrace(0, 0, 2.5)], index([]), { ground: slope, unit, vertical, free: () => true }).shrubs.filter(([x, y]) => y < slope(x) + 0.2 * vertical);
  for (const [x, y] of low) assert(Math.abs(y - slope(x)) < 0.12 * vertical);
});

test("a part of a town gets no more than its share, from all of its walls", () => {
  const list = Array.from({ length: 1000 }, (_, i) => i),
    some = thinned(list, 300);
  assert.equal(some.length, 300);
  assert(some[0] === 0 && some.at(-1) > 990 && new Set(some).size === 300);
  assert.equal(thinned(list, 2000), list);
});

test("no bed lies where somebody walks, and phones get fewer shrubs", () => {
  const list = many(2.5);
  assert.equal(plan(list, () => false).rings.length, 0);
  assert(hanging(plan(list, () => true, true)).length < 0.7 * hanging(plan(list)).length);
  assert.deepEqual(plan(list), plan(list));
  assert.deepEqual(plan([]), { rings: [], shrubs: [] });
});
