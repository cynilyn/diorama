// The hedgerows and rows of trees between the fields of a European town.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example } from "./examples.mjs";

registerTown(example("fellenbruck")); // the last one wins
const { planHedges } = await import("#engine/european-hedges.js"),
  { BERM, FIELD, fieldPlots } = await import("#engine/land-detail.js"),
  { speciesAt } = await import("#engine/urban-trees.js");

const UNIT = 150,
  randomizer = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  field = { rings: [], box: [-4, 4, -4, 4] },
  planned = (more) => planHedges([field], { unit: UNIT, ground: () => 0.1, angleOf: () => 0, own: () => ([x, z]) => Math.hypot(x, z) < 3, free: () => true, compact: false, randomizer, ...more });

test("trees and bushes stand on the grass between two plots, and many borders stay open", () => {
  const { trees, shrubs } = planned(),
    on = (metres) => ((metres % FIELD) + FIELD) % FIELD,
    borders = new Set(fieldPlots().map(({ x }) => x - BERM / 2));
  assert.ok(trees.length > 80 && shrubs.length > 200, `${trees.length} trees, ${shrubs.length} bushes`);
  for (const [x, z, r] of trees) {
    assert.ok([...borders].some((b) => Math.abs(on(x * UNIT + 0.001) - b) < 0.01), `a tree on a plot at ${x}, ${z}`);
    assert.ok(Math.hypot(x, z) < 3 && r * UNIT > 1.4 && r * UNIT < 5);
  }
  for (const [x, , z, r] of shrubs) assert.ok([...borders].some((b) => Math.abs(((on(x * UNIT) - b + FIELD / 2) % FIELD) - FIELD / 2) < 0.3) && Math.hypot(x, z) < 3 && r > 0);
  const lines = new Set(shrubs.map(([x, , z]) => `${Math.round(x * UNIT / 3)} ${Math.floor((z * UNIT) / 120)}`));
  assert.ok(lines.size < 60, `${lines.size} hedgerows`);
});

test("none of them is a conifer, nothing grows where something stands, and a phone gets no bushes", () => {
  const { trees } = planned();
  assert.ok(trees.every(([x, z, , tint, stand]) => !["fir", "pine"].includes(speciesAt(x, z, tint, stand))));
  assert.ok(new Set(trees.map(([x, z, , tint, stand]) => speciesAt(x, z, tint, stand))).size >= 3);
  assert.deepEqual(planned({ free: () => false }), { trees: [], shrubs: [] });
  assert.equal(planned({ compact: true }).shrubs.length, 0);
  assert.deepEqual(planned(), planned(), "always the same");
});
