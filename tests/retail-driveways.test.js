// Measures the ways into the filling station of the example town against its
// lot, road, terrain, bus stops and lamps.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { regionGround: ground, loadRegion } = await import("#engine/region.js");
const { createRegionalModels } = await import("#engine/regional-models.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { planRetailDriveways, KERB_LIFT } = await import("#engine/retail-driveways.js");

const UNIT = 150, // metres
  VERTICAL = 1.65 / UNIT; // of a chunk, in units
const WALK = 0.00045;
const map = loadRegion();
const models = createRegionalModels(ground, new T.MeshLambertMaterial());
const index = createStreetIndex(map, ground, models.occupied);
const plans = map.fuel.flatMap(({ gates }) => gates.flatMap((gate) =>
  planRetailDriveways(map.roads, ground, [gate]).map((plan) => ({ ...plan, end: gate.lift ?? KERB_LIFT }))));

const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
/** Points all over a driveway, with or without its shoulders. */
function* samples({ rows }, first = 0, last = 3) {
  for (let i = 1; i < rows.length; i++)
    for (let k = first; k < last; k++)
      for (let a = 0; a <= 8; a++)
        for (let b = 0; b <= 8; b++)
          yield mix(
            mix(rows[i - 1][k], rows[i - 1][k + 1], b / 8),
            mix(rows[i][k], rows[i][k + 1], b / 8),
            a / 8,
          );
}
/** Metres from a point to the closest carriageway, negative on it. */
const toRoad = (x, z) =>
  Math.min(...index.near(x, z, 40).map(({ seg, foot }) => foot.d * UNIT - seg.w / 2));
test("the filling station has ways in", () => {
  assert(plans.length > 1, `${plans.length}`);
});
test("no part lies on a road, and neighbours do not touch", () => {
  for (const plan of plans)
    for (const [x, , z] of samples(plan))
      assert(toRoad(x, z) > -0.02, `${(-toRoad(x, z)).toFixed(2)} m on a road`);
  for (const [i, plan] of plans.entries())
    for (const other of plans.slice(i + 1))
      for (const [x, , z] of samples(plan))
        for (const [u, , v] of other.rows.flat())
          assert(Math.hypot(x - u, z - v) * UNIT > 1.5, "Two driveways meet");
});
test("the slope is modest and even, clear of the ground and of the walk's paving", () => {
  for (const plan of plans) {
    for (const [x, y, z] of samples(plan, 1, 2)) {
      const lift = y - ground(x, z);
      assert(lift > WALK + 0.00005, `Only ${lift} units above the ground`);
      assert(lift < 0.004, `Floats ${(lift / VERTICAL).toFixed(2)} m above the ground`);
    }
    const { rows } = plan;
    for (const k of [1, 2])
      for (let i = 1; i < rows.length; i++) {
        const [p, q] = [rows[i - 1][k], rows[i][k]];
        const fall = (p[1] - q[1]) / VERTICAL,
          run = Math.hypot(p[0] - q[0], p[2] - q[2]) * UNIT;
        assert(fall > 0 && fall / run < 0.08, `Falls ${((fall / run) * 100).toFixed(1)} %`);
      }
    for (const k of [1, 2]) {
      const [x, y, z] = rows.at(-1)[k];
      assert(Math.abs(y - ground(x, z) - plan.end) < 1e-9);
    }
    // The shoulders run into the ground, so that no side hangs or stands upright.
    for (const row of rows)
      for (const [foot, edge] of [[row[0], row[1]], [row[3], row[2]]]) {
        assert(foot[1] < ground(foot[0], foot[2]), "A shoulder ends above the ground");
        assert(Math.hypot(foot[0] - edge[0], foot[2] - edge[2]) * UNIT > 0.14, "An upright side");
      }
  }
});
test("before a bend of its road a driveway has a height everywhere, and before a gap of it there is none", () => {
  const m = (list) => list.map(([x, z]) => [x / UNIT, z / UNIT]),
    entrance = { ends: m([[-6, 0], [6, 0]]), out: [0, 1], top: 0.1 },
    road = (p) => ({ kind: "minor", w: 8, p: m(p) }),
    level = () => 0;
  for (const bend of [0, 3, 6, 9, 12]) for (const at of [-7, -3, 0, 1.3, 5]) {
    // It bends away from the lot, so that its edges leave a gap on this side.
    const [plan] = planRetailDriveways([road([[-80, 10 + bend * 2], [at, 10], [80, 10 + bend * 2]])], level, [entrance]);
    assert(plan, `none at a bend of ${bend}`);
    assert(plan.rows.flat(2).every(Number.isFinite), `nowhere at a bend of ${bend}`);
  }
  assert.deepEqual(planRetailDriveways([road([[-80, 10], [-6.05, 10]]), road([[-5.95, 10], [80, 10]])], level, [entrance]), []);
});
test("without a road in reach there is no driveway", () => {
  assert.deepEqual(planRetailDriveways([], ground), []);
  assert.deepEqual(planRetailDriveways(map.roads.filter((r) => r.kind !== "primary"), ground), []);
});
