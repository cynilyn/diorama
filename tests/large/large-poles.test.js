// The poles of a large town have to be found while its page loads.
import assert from "node:assert/strict";
import { cpuTime } from "./cpu-time.js";
import test from "node:test";

const { loadRegion, regionGround: ground } = await import("#engine/region.js"),
  { createStreetIndex, crossingsOf } = await import("#engine/regional-streets.js"),
  { homePlots } = await import("#engine/home-plots.js"),
  { planPoles } = await import("#engine/lane-poles.js"),
  { default: region } = await import("#town/region.json");

test("the poles of a town of 900 m full of lanes are found in a moment", (t) => {
  const map = loadRegion(),
    index = createStreetIndex(map, ground),
    unit = 150,
    vertical = 1.65 / unit,
    plots = homePlots(map, unit),
    sites = crossingsOf(index),
    from = cpuTime(),
    { list, spans } = planPoles(map, { index, sites, ground, unit, vertical, bounds: region.bounds, plots, taken: () => false, topOf: ({ p: [[x, z]], h }) => ground(x, z) + h * vertical }),
    took = cpuTime() - from;
  t.diagnostic(`${list.length} poles in ${took.toFixed(0)} ms`);
  assert.ok(list.length > 500 && spans.length > 500, `${list.length} poles, ${spans.length} spans`);
  assert.ok(took < 3000, `${took} ms`);
});
