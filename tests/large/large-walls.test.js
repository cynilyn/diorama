// The walls of the yards in a large town, where a look from each of them at all others takes seconds.
import assert from "node:assert/strict";
import { cpuTime } from "./cpu-time.js";
import test from "node:test";

const { loadRegion } = await import("#engine/region.js"),
  { addHomeWalls, homePlots, paintHomePlots } = await import("#engine/home-plots.js"),
  { default: { bounds: [x0, x1, z0, z1] } } = await import("#town/region.json");

const UNIT = 150,
  plots = homePlots(loadRegion(), UNIT);
/** Where the walls of a part of the town stand, and what it took to find that. */
function wallsIn(rect) {
  const found = [],
    batch = { index: { push() {} }, push: (x, _, z) => found.push(`${x.toFixed(5)} ${z.toFixed(5)}`) },
    from = cpuTime();
  addHomeWalls(batch, plots, rect, { ground: () => 0, unit: UNIT, vertical: 1 / UNIT });
  return { found, took: cpuTime() - from };
}

test("the yards of a town of 900 m are painted and walled in a moment, and the same in parts as at once", () => {
  assert.equal([...plots.prepare([x0, x1, z0, z1])].length > 0, true);
  const list = plots.near([x0, x1, z0, z1]),
    pieces = list.reduce((sum, o) => sum + o.pieces.length, 0);
  assert.ok(list.length > 1000 && pieces > 1000, `${list.length} yards with ${pieces} pieces of wall`);
  const ctx = new Proxy({}, { get: (own, key) => own[key] ?? (() => {}), set: (own, key, value) => ((own[key] = value), true) }),
    from = cpuTime();
  paintHomePlots(ctx, plots, [x0, z0, x1 - x0, z1 - z0], { unit: UNIT });
  const painted = cpuTime() - from,
    { found, took } = wallsIn([x0, z0, x1 - x0, z1 - z0]);
  assert.ok(painted < 200 && took < 500, `${painted} ms for the paint, ${took} ms for the walls`);
  const parts = [];
  for (let x = x0; x < x1 - 0.01; x++) for (let z = z0; z < z1 - 0.01; z++) parts.push(...wallsIn([x, z, 1, 1]).found);
  assert.ok(found.length > 10000);
  assert.deepEqual(parts.sort(), found.sort());
});
