import assert from "node:assert/strict";
import test from "node:test";
import { addCourtBeds, outlineOf, planCourtBeds } from "#engine/court-beds.js";
import { addBorders, bordered, DEEP, planBorders } from "#engine/wall-borders.js";

const unit = 150,
  vertical = 1.65 / unit,
  RECT = [-100, 100, -60, 60].map((n) => n / unit),
  /** An open court between houses, `half` metres wide on each side of its middle line. */
  court = (half) => (x, z, metres) => Math.abs(z * unit) + metres < half && Math.abs(x * unit) + metres < 90;
const plan = (half, more) => planCourtBeds([RECT], { unit, vertical, ground: () => 0, free: court(half), ...more });
/** A batch as in region.js, which keeps what it is given. */
const batchOf = () => {
  const list = [];
  return { list, index: [], push: (...o) => list.push(o) - 1 };
};

test("beds lie whole in the open ground, apart from each other", () => {
  for (const half of [2.8, 3.2, 4, 12]) {
    const beds = plan(half);
    assert(beds.length > 3, `${beds.length} in a court of ${2 * half} m`);
    for (const bed of beds) {
      for (const [x, z] of outlineOf(bed, unit, 24)) assert(court(half)(x, z, 0.9), `${half}: ${x * unit}, ${z * unit}`);
      for (const o of beds) assert(o === bed || Math.hypot(o.x - bed.x, o.z - bed.z) * unit >= 11);
    }
  }
  assert.equal(plan(2.1).length, 0, "no room to go by");
  assert(plan(12)[0].half[0] > plan(3.2)[0].half[0], "the largest that fits");
});

test("on a slope their top is level and the rim a wall, and on a steep one there is none", () => {
  const slope = (share) => plan(12, { ground: (x) => x * share * 1.65 });
  for (const bed of slope(0.1)) {
    if (bed.half[0] > 3) assert.equal(bed.rim, "block");
    for (const [x] of outlineOf(bed, unit, 10)) assert(bed.level > x * 0.165);
  }
  assert(slope(0.1).length > 3);
  assert(slope(0.45).every(({ half }) => half[0] < 2.2));
  assert.equal(slope(0.6).length, 0);
});

test("a bed is closed, faces upwards and outwards, and its plants stay within it", () => {
  for (const compact of [false, true]) for (const bed of plan(12)) {
    const batch = batchOf(), shrubs = [];
    addCourtBeds(batch, [bed], { unit, vertical, ground: () => 0, compact }, shrubs);
    assert(batch.list.length < (compact ? 160 : 300), `${batch.list.length} vertices`);
    const at = (i) => batch.list[i];
    for (let i = 0; i < batch.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(batch.index[i + k])),
        [u, v] = [b, c].map((q) => [0, 1, 2].map((k) => q[k] - a[k])),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        same = n[0] * a[3] + n[1] * a[4] + n[2] * a[5];
      assert(same > -1e-12, `triangle ${i / 3} is seen from behind`);
    }
    const p = outlineOf(bed, unit, 24);
    for (const [x, , z, r] of shrubs)
      assert(p.every(([a, b], i) => {
        const [c, d] = p[(i + 1) % 24];
        return ((x - a) * (d - b) - (z - b) * (c - a)) / Math.hypot(c - a, d - b) < -0.5 * r;
      }), "a shrub hangs over the rim");
  }
});

const wall = (x, length, more) => ({ a: [x / unit, 0], ux: 1, uz: 0, nx: 0, nz: 1, length, use: "house", foot: 0, clear: () => true, ...more });
test("borders lie at the walls of houses, clear of doors and with room to go by", () => {
  const walls = Array.from({ length: 60 }, (_, i) => wall(i * 37.3, 6 + (i % 9), { clear: (s, half) => Math.abs(s - 2) > half + 0.6 })),
    beds = planBorders(walls, { unit, free: () => true });
  assert(beds.length > 15 && beds.length <= 45, `${beds.length}`);
  for (const { wall: { length }, s, half } of beds) assert(half >= 1.1 && s - half > 0.8 && s + half < length - 0.8 && Math.abs(s - 2) > half + 0.6);
  for (const { wall: w } of beds) assert(bordered(w, unit));
  assert.equal(planBorders(walls, { unit, free: () => true, built: (x, z) => z * unit > 1.5 }).length, 0, "a narrow gap");
  assert.equal(planBorders(walls.map((o) => ({ ...o, use: "shop" })), { unit, free: () => true }).length, 0, "a shop window");
  const batch = batchOf(), shrubs = [],
    taken = addBorders(batch, beds, { unit, vertical, level: () => 0 }, shrubs);
  assert(taken.length >= beds.length);
  for (const [, , z, r] of shrubs) assert(z > 0 && z * unit + 0.4 * r * unit < DEEP + 0.05);
  assert.equal(addBorders(batchOf(), beds, { unit, vertical, level: (x) => x * 0.5 }, []).length, 0, "a steep lane");
});
