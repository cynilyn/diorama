// The walks from shop doors to the street: planning first, then the example town.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { regionGround, loadRegion } = await import("#engine/region.js");
const { createFacades } = await import("#engine/region-facades.js");
const { default: data } = await import("#town/region.json");
const { addSpecialtyShops, createRoadIndex, planSpecialtyShops } = await import("#engine/specialty-shops.js");
const { pavementOf } = await import("#engine/road-metres.js");
const { PAVEMENT_CAP, addShopPavement, createObstacleIndex } = await import("#engine/shop-pavement.js");
const { HALF, KERB, createApproachIndex, planAccess } = await import("#engine/shop-access.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const metre = { unit: UNIT, vertical: VERTICAL };
const front = { a: [0, 0], ux: 1, uz: 0, nx: 0, nz: -1 };
const road = (z, kind = "minor", w = 6) => ({ kind, w, p: [[-50 / UNIT, z / UNIT], [60 / UNIT, z / UNIT]] });
const look = (...roads) => createApproachIndex(roads, UNIT)(front, 5, 4);
const free = () => true;

test("a walk overlaps the raised pavement and stops before its kerb", () => {
  // Asphalt from 9 m on, so the pavement begins at 7 m.
  const way = look(road(-12)),
    plan = planAccess(4, way, free);
  assert(Math.abs(way.sidewalk - 7) <= 0.25);
  assert.equal(plan.meets, "sidewalk");
  assert(plan.level > 7 && plan.end > plan.level && plan.end <= 9 - KERB);
  // A forecourt that already lies on the pavement only needs the ramp.
  assert.equal(planAccess(4, look(road(-8.5)), free).level, 4);
});

test("service lanes and open ground get a ramp to the ground", () => {
  const lane = planAccess(4, look(road(-8, "service", 5)), free);
  assert.equal(lane.meets, "ground");
  assert(lane.end < 5.5);
  assert.deepEqual(planAccess(4, look(), free), { meets: "ground", level: 4, end: 5.5 });
  // A lane before the pavement: the walk does not cross it.
  assert.equal(planAccess(4, look(road(-7.5, "service", 3), road(-14)), free).meets, "ground");
});

test("without room there is no walk", () => {
  assert.equal(planAccess(4, look(), () => false), null);
  assert.equal(planAccess(4, { sidewalk: Infinity, road: 4.2 }, free), null);
});

const map = loadRegion();
const facades = createFacades({ ground: regionGround, ...metre });
facades.classify(map);
const paved = createRoadIndex(map.roads, UNIT),
  blocked = createObstacleIndex(map, UNIT);
const [X0, X1, Z0, Z1] = data.bounds;
const cellOf = (x, z) =>
  Math.min(9, Math.floor(((z - Z0) / (Z1 - Z0)) * 10)) * 6 + Math.min(5, Math.floor(((x - X0) / (X1 - X0)) * 6));
const chunks = Array.from({ length: 60 }, () => []);
for (const b of map.buildings)
  if (!b.restored) chunks[cellOf((b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2)].push(b);
const survey = facades.shopSeat;
function paveChunk(buildings, compact) {
  const nothing = { index: [], count: 0, push() { return this.count++; } };
  const shops = addSpecialtyShops(nothing, planSpecialtyShops(buildings, { compact, unit: UNIT, paved }), survey, {
    ...metre, compact, paved,
  });
  const batch = {
    index: [], position: [],
    get count() { return this.position.length / 3; },
    push(x, y, z) { return this.position.push(x, y, z) / 3 - 1; },
  };
  return { batch, ...addShopPavement(batch, shops, survey, { ...metre, ground: regionGround, compact, paved, blocked }) };
}
function within(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
      inside = !inside;
  return inside;
}
const cars = map.roads.filter((r) => !r.bridge && !["path", "rail", "runway"].includes(r.kind));
/** Metres from a point to the nearest asphalt of some roads. */
const toAsphalt = (roads, x, z) =>
  Math.min(...roads.flatMap(({ p, w }) =>
    p.slice(1).map(([c, d], i) => {
      const [a, b] = p[i];
      const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
      return Math.hypot(x - a - t * (c - a), z - b - t * (d - b)) * UNIT - w / 2;
    }),
  ));

for (const compact of [false, true]) {
  const device = compact ? "compact" : "desktop";
  test(`walks on the map reach the street and block nothing (${device})`, (t) => {
    const count = { sidewalk: 0, ground: 0 };
    let doors = 0;
    chunks.forEach((buildings, i) => {
      const { batch, walks, patches, covers } = paveChunk(buildings, compact);
      assert(batch.count <= PAVEMENT_CAP[device]);
      doors += patches.reduce((sum, { site }) => sum + 1 + site.more.length, 0);
      for (const { front: f, s, depth, level, end, meets } of walks) {
        count[meets]++;
        const at = (u, out) => [
          f.a[0] + (u * f.ux + out * f.nx) / UNIT,
          f.a[1] + (u * f.uz + out * f.nz) / UNIT,
        ];
        const [mx, mz] = at(s, depth);
        const near = cars.filter(({ box }) =>
          mx > box[0] - 0.2 && mx < box[1] + 0.2 && mz > box[2] - 0.2 && mz < box[3] + 0.2);
        for (const u of [s - HALF, s, s + HALF])
          for (const out of [depth + 0.05, (depth + end) / 2, end]) {
            const point = at(u, out);
            assert(!buildings.some((b) => within(b.p, ...point)), `Chunk ${i}: a walk in a building`);
            assert(toAsphalt(near, ...point) > 0, `Chunk ${i}: a walk on a road`);
            assert(covers(...point, 1e-6), `Chunk ${i}: a tree may grow on a walk`);
          }
        const beyond = at(s, end + 0.9);
        assert(!buildings.some((b) => within(b.p, ...beyond)), `Chunk ${i}: a walk ends at a wall`);
        if (meets === "sidewalk") {
          const streets = near.filter((r) => r.kind !== "service");
          assert(streets.some((r) => toAsphalt([r], ...at(s, level)) <= pavementOf(r)), `Chunk ${i}: a walk ends short`);
        }
      }
    });
    t.diagnostic(`${count.sidewalk} walks to a pavement, ${count.ground} to the ground, for ${doors} doors`);
    assert(count.sidewalk > 0 && count.ground > 0);
  });
}
