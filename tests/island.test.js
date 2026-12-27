// A town that is an island: only its coast is told, and the sea comes by itself.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf } from "../skills/town-diorama/maker/faults.mjs";
import { areaOf, coastOf, inside, toLine } from "../skills/town-diorama/maker/geometry.mjs";
import { blocksOf } from "../skills/town-diorama/maker/streets.mjs";
import { complete, filesOf, layOut } from "../skills/town-diorama/maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { folderWith, plain } from "./examples.mjs";

const island = [[-150, -20], [-120, -95], [-40, -130], [50, -120], [130, -70], [150, 10], [110, 85], [40, 92], [-40, 92], [-100, 80]],
  plan = plain({
    size: 440, island, zoneAt: ([, z]) => (z > 45 ? "waterfront" : z > -25 ? "village" : "wood"), height: (q) => 1.2 + 10 * Math.min(1, toLine(coastOf(island), q, true).d / 80),
    streets: [{ kind: "tertiary", w: 8, p: [[-110, 58], [-40, 62], [40, 62], [105, 52]], straight: true }, { kind: "minor", p: [[-115, 5], [115, 5]] }, { kind: "minor", p: [[-80, 60], [-80, 5]] }, { kind: "minor", p: [[70, 58], [70, 5]] }],
    quays: [[9, [[-40, 92], [40, 92]]]],
  });
registerTown(folderWith(filesOf(plan)));
const { loadRegion } = await import("#engine/region.js");

test("an island lies in the sea, with houses on it and without faults", () => {
  const all = complete(plan),
    town = layOut(plan);
  assert.ok(inside(all.sea, [-200, 0]) && inside(all.sea, [200, 200]) && !inside(all.sea, [0, 0]));
  assert.ok(town.buildings.length > 30);
  assert.deepEqual(faultsOf(all, town), []);
  for (const { p } of town.streets) for (const q of p) assert.ok(!inside(all.sea, q), `${q}`);
  assert.deepEqual(complete(all).sea, all.sea, "completed twice");
});

test("its outline may be told either way round, and is soft but for its long straight sides", () => {
  assert.deepEqual(coastOf([...island].reverse()), coastOf(island));
  for (const q of island) assert.ok(toLine(coastOf(island), q, true).d < 0.01);
  assert.ok(coastOf(island).length > 3 * island.length);
});

test("the sea is drawn with a hole, so that no line of sand leads to its edge", () => {
  const [sea] = loadRegion().areas.filter(({ kind }) => kind === "water");
  assert.equal(sea.rings.length, 2);
});

test("an island beyond the edge, or beside another sea, is refused", () => {
  assert.throws(() => complete({ ...plan, island: [[-100, 0], [0, -80], [100, 0], [0, 80], [-100, 0], [-100, 0]] }), /without those told twice/);
  assert.throws(() => complete({ ...plan, size: 300 }), /has to lie within the town/);
  assert.throws(() => complete({ ...plan, sea: [[0, 100], [100, 100], [100, 150]], shore: [[0, 100], [100, 100]] }), /not both/);
});

test("the ground around streets that meet no others is told once", () => {
  const square = (r) => ({ p: [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]] }),
    rings = blocksOf([square(100), square(40), square(10)]);
  assert.equal(rings.length, 3);
  assert.equal(Math.round(rings.reduce((sum, ring) => sum + areaOf(ring), 0)), 200 * 200);
});

test("the first point may be told again as the last, and a railway does not run out into the sea", () => {
  assert.deepEqual(coastOf([...island, island[0]]), coastOf(island));
  const railway = { ...plan, rail: [[-220, -40], [220, -40]] };
  assert.match(faultsOf(complete(railway), layOut(railway)).join(), /The railway runs into the sea/);
});

test("a street that ends some way before the shore closes its block, and a block of many zones is told", () => {
  const four = { ...plan, zoneAt: ([x, z]) => (z > 45 ? "waterfront" : x < 0 ? "village" : "wood"), quays: [] },
    zones = layOut(four).areas.filter(({ place }) => place).map(({ zone }) => zone);
  assert.ok(new Set(zones).size >= 3, zones.join());
  // A promenade bounds the block itself, and what lies beyond it stays one.
  const alley = { kind: "minor", p: [[0, -120], [0, 70]] },
    beyond = (streets) => layOut(plain({ sea: [[-400, 110], [400, 110], [400, 400], [-400, 400]], shore: [[-400, 110], [400, 110]], zoneAt: ([, z]) => (z > 110 ? null : z > 85 ? "seaside" : "village"), streets: [{ kind: "minor", p: [[-150, 85], [150, 85]] }, { kind: "minor", p: [[-150, -120], [150, -120]] }, ...streets] })).areas.filter(({ zone, place }) => zone === "seaside" && place).length;
  assert.equal(beyond([{ ...alley, blind: true }]), beyond([]));
  const many = { ...plan, quays: [], streets: [{ kind: "minor", p: [[-20, 0], [20, 0]] }], zoneAt: ([x, z]) => ["village", "wood", "farm", "park", "old", "villa"][(Math.floor(x / 15) * 2 + Math.floor(z / 15) * 3 + 600) % 6] };
  assert.match(faultsOf(complete(many), layOut(many)).join(), /zoneAt\(\) tells 6 zones there/);
});
