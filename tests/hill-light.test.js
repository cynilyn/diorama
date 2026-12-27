// Trees on a hill are lighter on the side of the sun, and darker behind the crest and in a hollow.
import assert from "node:assert/strict";
import test from "node:test";
import { hillLight } from "#engine/hill-light.js";

const how = { unit: 150, vertical: 1.65 / 150 },
  // Metres in, units out.
  ground = (height) => (x, z) => height(x * 150, z * 150) * how.vertical;
test("level ground changes nothing, and a hill has a light and a dark side", () => {
  const flat = hillLight(ground(() => 20), how), hill = hillLight(ground((x) => 60 * Math.exp(-((x / 70) ** 2))), how);
  assert.equal(flat(1, 1), 1);
  const [west, crest, east] = [-50, 0, 50].map((x) => hill(x / 150, 0));
  assert.ok(west > 1.05 && east < 0.9 && crest >= 1, `${west}, ${crest}, ${east}`);
});
test("a hollow is darker than a slope of the same steepness, and nothing gets black or glaring", () => {
  const slope = hillLight(ground((x, z) => 0.5 * z), how), hollow = hillLight(ground((x, z) => 0.5 * z + 0.6 * Math.abs(x)), how), cliff = hillLight(ground((x) => 9 * x), how);
  assert.ok(hollow(0, 0) < slope(0, 0) - 0.05);
  for (const x of [-1, 0, 1]) assert.ok(cliff(x, 0) >= 0.6 && cliff(x, 0) <= 1.25);
});
