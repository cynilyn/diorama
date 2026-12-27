import assert from "node:assert/strict";
import test from "node:test";
import { COURT, addCourts, planCourts } from "#engine/court-life.js";

const unit = 150,
  vertical = 1.65 / unit,
  m = 1 / unit;
/** Houses of 14 by 10 metres, 40 m apart. */
const houses = (shop, count = 60) => Array.from({ length: count }, (_, i) => {
  const [x, z] = [(i % 8) * 40, Math.floor(i / 8) * 40],
    p = [[x, z], [x + 14, z], [x + 14, z + 10], [x, z + 10]].map((q) => q.map((n) => n * m)),
    sides = p.map(([a, b], k) => {
      const [c, d] = p[(k + 1) % 4], l = Math.hypot(c - a, d - b), [ux, uz] = [(c - a) / l, (d - b) / l];
      return { a: { x: a, y: b }, l, ux, uz, nx: uz, nz: -ux };
    });
  return { p, shop, sides };
});
const plan = (shop, more = {}) => planCourts(houses(shop), { unit, vertical, ground: () => 0, free: () => true, ...more });
const cornersOf = ({ x, z, u, v, half: [a, b] }) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([s, t]) => [x * unit + u * s - v * t, z * unit + v * s + u * t]);

test("neighbours leave their things before their own walls, and a way along these stays free", () => {
  const list = plan(false);
  assert(list.length > 60);
  assert.deepEqual([...new Set(list.map(({ kind }) => kind))].sort(), Object.keys(COURT).sort());
  for (const o of list) for (const [x, z] of cornersOf(o)) {
    const [dx, dz] = [((x % 40) + 40) % 40, ((z % 40) + 40) % 40],
      off = Math.hypot(Math.max(0, dx > 27 ? 0 : dx - 14, dx > 27 ? 40 - dx : 0), Math.max(0, dz > 25 ? 0 : dz - 10, dz > 25 ? 40 - dz : 0));
    assert(off > 2.2, `${o.kind} is ${off.toFixed(1)} m from a wall`);
  }
  for (const [i, o] of list.entries()) for (const other of list.slice(i + 1)) assert(Math.hypot(o.x - other.x, o.z - other.z) * unit > 7);
});

test("a shop has no washing or jars, and nothing stands where somebody passes or on a slope", () => {
  assert(plan(true).every(({ kind }) => !["washing", "jars"].includes(kind)));
  assert.equal(plan(false, { free: () => false }).length, 0);
  assert.equal(plan(false, { ground: (x) => x * 0.5 }).filter(({ u }) => Math.abs(u) > 0.5).length, 0);
});

test("all of them are drawn within their place, and with less on phones", () => {
  const list = plan(false);
  let last = Infinity;
  for (const compact of [false, true]) {
    let total = 0;
    for (const o of list) {
      const batch = { position: [], index: [], push(...v) { batch.position.push(v.slice(0, 3)); return batch.position.length - 1; } },
        shrubs = [];
      addCourts(batch, [o], { unit, vertical, ground: () => 0, compact, here: () => true }, shrubs);
      assert(batch.position.length > 20 && batch.position.length < 950, `${o.kind}: ${batch.position.length}`);
      for (const [x, y, z] of [...batch.position, ...shrubs]) {
        const [dx, dz] = [(x - o.x) * unit, (z - o.z) * unit];
        assert(Math.abs(dx * o.u + dz * o.v) < o.half[0] + 0.15 && Math.abs(dz * o.u - dx * o.v) < o.half[1] + (o.kind === "platform" ? 0.3 : 0.15), `${o.kind} reaches ${dx.toFixed(2)}, ${dz.toFixed(2)}`);
        assert(y > -0.3 * vertical && y < 2.7 * vertical);
      }
      total += batch.position.length;
    }
    assert(total < last);
    last = total;
  }
});
