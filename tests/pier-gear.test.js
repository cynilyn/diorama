// Jetties over a made-up harbour: water from z = 0 on, and land in the north that rises to 2.6 m.
import test from "node:test";
import assert from "node:assert/strict";
import { addPiers } from "#engine/harbour.js";
import { addPierGear, moorAtPiers } from "#engine/pier-gear.js";

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const wet = (x, z) => z * UNIT > 0;
const kit = { unit: UNIT, vertical: VERTICAL, ground: (x, z) => Math.max(0, Math.min(2.6, (-z * UNIT) / 3 - 0.6)) * VERTICAL };
const jetty = (x, length = 31, wide = 3) => ({ p: m([[x, -3], [x, length - 3]]), wide });
function batch() {
  return {
    points: [], normals: [], index: [], blocks: [],
    push(...q) {
      this.normals.push(q.slice(3, 6));
      return this.points.push(q.slice(0, 3)) - 1;
    },
    add(p, foot, top, metres, wall, roof, kind) {
      this.blocks.push({ p, foot, top, kind });
    },
  };
}
const drawn = (piers, own = () => true, where = wet) => {
  const b = batch();
  addPierGear(b, piers, kit, where, own);
  return b;
};

test("boats lie on the water beside a jetty, clear of it, of the next one and of each other", () => {
  const piers = [-60, -30, 0, 9.5, 60].map((x) => jetty(x)),
    there = [{ x: -55 / UNIT, z: 3 / UNIT, way: [1, 0], long: 12 }],
    boats = moorAtPiers(piers, there, wet, UNIT);
  assert.ok(boats.length >= 6, `${boats.length}`);
  for (const [i, { x, z, way, long }] of boats.entries()) {
    assert.ok(Math.abs(way[0]) < 1e-9 && Math.abs(Math.abs(way[1]) - 1) < 1e-9, "along the jetty");
    assert.ok(z * UNIT - long / 2 > 0, "on land");
    const [off, next] = [-60, -30, 0, 9.5, 60].map((a) => Math.abs(x * UNIT - a) - 1.5 - (long * 0.29) / 2).sort((a, b) => a - b);
    assert.ok(off > 0.5 && next > 2.3, `${off} and ${next} m from jetties`);
    for (const o of boats.slice(i + 1))
      assert.ok(Math.abs(o.x - x) * UNIT > ((o.long + long) * 0.29) / 2 || Math.abs(o.z - z) * UNIT > (o.long + long) / 2, "two in one place");
    assert.ok(Math.hypot(there[0].x - x, there[0].z - z) * UNIT > (12 + long) / 2, "where another lies already");
  }
  assert.deepEqual(moorAtPiers(piers, there, wet, UNIT), boats, "always the same ones");
});

test("nobody moors a boat where harbour.js has one, and the other way round", () => {
  // Two pieces of 20 m, each as short as a finger.
  const bent = { p: m([[0, 4], [20, 4], [20, 24]]), wide: 3 },
    b = batch();
  addPiers(b, [bent], kit, () => true);
  assert.equal(b.blocks.length, 2, "nothing but the slabs");
  assert.ok(moorAtPiers([bent], [], wet, UNIT).length > 0);
});

test("short fingers, narrow walks and piers with an outline of their own are left to harbour.js", () => {
  const others = [jetty(0, 20), jetty(20, 60, 1.2), { p: m([[-20, 0], [20, 0], [20, 60], [-20, 60]]), wide: 0 }];
  assert.equal(moorAtPiers(others, [], wet, UNIT).length, 0);
  const b = drawn(others);
  assert.equal(b.blocks.length + b.points.length, 0);
});

test("a jetty stands on legs in the water, and nothing of it hangs over the land but the gangway", () => {
  const b = drawn([jetty(0)]);
  const legs = b.blocks.filter(({ foot }) => foot < -1.1 * VERTICAL);
  assert.ok(legs.length >= 8 && legs.length % 2 === 0, `${legs.length} legs`);
  for (const { p, foot, top } of b.blocks) {
    assert.ok(top > foot, "upside down");
    for (const [x, z] of p) assert.ok(z * UNIT > -0.1 && z * UNIT < 28.3 && Math.abs(x * UNIT) < 1.8, `${x * UNIT}, ${z * UNIT}`);
  }
  assert.ok(b.blocks.some(({ kind }) => kind === -3), "lamps");
  const [from, to] = [Math.max(...b.points.map(([, y]) => y)), b.points.filter(([, , z]) => z * UNIT < -0.2)];
  assert.ok(from > 0 && to.length, "a gangway from the quay");
  for (let i = 0; i < b.index.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => b.points[b.index[i + k]]),
      n = b.normals[b.index[i]],
      [s, t] = [q, r].map((o) => o.map((v, k) => v - p[k]));
    assert.ok(n[0] * (s[1] * t[2] - s[2] * t[1]) + n[1] * (s[2] * t[0] - s[0] * t[2]) + n[2] * (s[0] * t[1] - s[1] * t[0]) > -1e-15, "a face that looks inwards");
  }
});

test("a jetty over dry land gets nothing, and one part of the map draws each piece", () => {
  assert.equal(drawn([jetty(0)], () => true, () => false).blocks.length, 0);
  const whole = drawn([jetty(0)]).blocks.length,
    halves = [-1, 1].map((side) => drawn([jetty(0)], (x, z) => Math.sign(z - 5 / UNIT) === side).blocks.length);
  assert.deepEqual(halves.toSorted((a, b) => a - b), [0, whole]);
});
