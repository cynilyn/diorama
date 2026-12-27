// The ways of a large town have to be found while its page loads.
import assert from "node:assert/strict";
import { cpuTime } from "./cpu-time.js";
import test from "node:test";

const { loadRegion } = await import("#engine/region.js"),
  { createStreetIndex } = await import("#engine/regional-streets.js"),
  { planWays } = await import("#engine/strolls.js"),
  { default: region } = await import("#town/region.json");

test("the ways of a town of 900 m are found in a moment", () => {
  const map = loadRegion(),
    index = createStreetIndex(map, () => 0),
    from = cpuTime(),
    ways = planWays(map, { index, stops: [], moving: new Set(), bounds: region.bounds }),
    took = cpuTime() - from;
  assert.ok(ways.length > 20, `${ways.length} ways`);
  assert.ok(took < 5000, `${took} ms`);
});
