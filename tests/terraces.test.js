// Rows of brick beside a mill, the yard of a mill among fields, and boats of wood at short piers.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf } from "#maker/faults.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { folderWith } from "./examples.mjs";
import { plan } from "./towns/muehlau/plan.mjs";

const files = filesOf(plan);
registerTown(folderWith(files));
const { Color } = await import("three"),
  { loadRegion } = await import("#engine/region.js"),
  { terraceRoof } = await import("#engine/european-terraces.js"),
  { addPiers } = await import("#engine/harbour.js"),
  { familyFor } = await import("#engine/european-walls.js"),
  map = loadRegion();

test("a terrace is a long low building along its street, and no greenhouse beside a field", () => {
  assert.deepEqual(faultsOf(complete(plan), layOut(plan)), []);
  const rows = map.buildings.filter(({ brick }) => brick);
  assert.ok(rows.length > 20, `${rows.length} rows`);
  assert.equal(map.buildings.filter(({ tunnel }) => tunnel).length, 0);
  for (const { p, h } of rows) {
    const [wide, deep] = [0, 1].map((i) => Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) * 150);
    assert.ok(wide > 10.5 && wide > deep && deep < 9 && h < 7, `${wide} by ${deep} m, ${h} m high`);
  }
});
test("its roof has a chimney for every house, and lies on its walls", () => {
  const color = new Color("#555555"),
    faces = terraceRoof({ s0: 0, s1: 28, t0: 0, t1: 8 }, { wall: color, color, compact: true }),
    lids = faces.filter(({ out, points }) => out[2] === 1 && points.every(([, , y]) => y > 2));
  assert.equal(lids.length, 6);
  for (const { points } of faces) for (const [s, t] of points) assert.ok(s > -0.2 && s < 28.2 && t > -0.4 && t < 8.4);
});
test("a mill among fields gets its yard and walls of brick", () => {
  const yard = JSON.stringify(filesOf(plan).region.areas),
    without = JSON.stringify(filesOf({ ...plan, zoneAt: (q) => (plan.zoneAt(q) === "works" ? "farm" : plan.zoneAt(q)) }).region.areas);
  assert.notEqual(yard, without);
  const [x, z] = [-60 / 150, 150 / 150],
    around = map.areas.filter(({ kind, box: [x0, x1, z0, z1] }) => kind === "industrial" && x > x0 && x < x1 && z > z0 && z < z1);
  assert.equal(around.length, 1);
  const { theme, ...korean } = { ...plan, landmarks: [], zoneAt: () => "farm" };
  assert.equal(theme, "european");
  assert.equal(familyFor({ type: 3, works: true, n: 0 }), 4, "walls of brick");
  assert.equal(familyFor({ type: 3, n: 0 }), 6, "and a barn elsewhere");
  assert.ok(!("terraces" in filesOf(korean).known), "other towns have no word of them");
});
test("rows on a slope are short, so that no door hangs high over the pavement", () => {
  const { height } = complete(plan),
    rises = map.buildings.filter(({ brick }) => brick).map(({ p }) => {
      const [a, b] = p.map((q) => height(q.map((n) => n * 150)));
      return { rise: Math.abs(a - b), long: Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) * 150 };
    });
  assert.ok(rises.every(({ rise, long }) => rise <= 0.85 || long < 11.5), JSON.stringify(rises.filter(({ rise }) => rise > 0.85)));
  assert.ok(rises.some(({ rise }) => rise > 0.4), "some do climb");
});
test("boats of wood lie at a short pier, off the quay, and their sails are lit from outside", () => {
  const unit = 150, vertical = 1.65 / unit;
  let sheets = 0;
  for (let i = 0; i < 40; i++) {
    const points = [], hulls = [], x = i * 0.37, z = i * 0.11,
      batch = { index: [], push: (...o) => points.push(o) - 1, add: (outline) => hulls.push(outline) };
    addPiers(batch, [{ p: [[x, z], [x + 6.6 / unit, z]], wide: 2 }], { ground: () => 0, unit, vertical }, () => true);
    for (const [q] of hulls.slice(1).flat().map((o) => [o])) assert.ok((q[0] - x) * unit > 0.2, "the stern is in the quay");
    if (hulls.length > 1) assert.ok(points.length > 40, "the rims and spars of addSloop()");
    for (let k = 0; k < batch.index.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => points[batch.index[k + n]]),
        [u, v] = [b, c].map((o) => [0, 1, 2].map((n) => o[n] - a[n])),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        size = Math.hypot(...n);
      if (size < 1e-9) continue;
      assert.ok(n[0] * a[3] + n[1] * a[4] + n[2] * a[5] > 0, "a face looks the other way than its light");
      if (size > 3e-4 && Math.abs(a[5]) === 1) sheets++;
    }
  }
  assert.ok(sheets > 8, `${sheets} faces of sails`);
});
