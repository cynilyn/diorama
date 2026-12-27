// The corrected ground of the towns against the heights of the data and the example town.
import test from "node:test";
import assert from "node:assert/strict";

const { gradeUrban, readMap } = await import("#engine/urban-grade.js");
const { levelLots: lots } = await import("#town/places.js");
const { default: data } = await import("#town/region.json");

const { cols, rows } = data.terrain;
const [X0, X1, Z0, Z1] = data.bounds;
const METRES = data.metadata.metersPerUnit,
  VERTICAL = 1.65 / METRES;
const bytes = Buffer.from(data.terrain.data, "base64");
const heights = Float32Array.from({ length: cols * rows }, (_, n) => (bytes.readUInt16LE(n * 2) / 100) * VERTICAL);
const raw = heights,
  now = gradeUrban(raw.slice(), data, lots);
const map = readMap(data);

test("the map is read completely", () => {
  assert.equal(map.areas.length, data.areas.count);
  assert.equal(map.roads.length, data.roads.count);
  assert.equal(map.streams.length, data.streams.count);
  for (const [{ p, kind }, beyond] of [...map.roads.map((road) => [road, 0]), ...map.streams.map((stream) => [stream, 0.2])]) {
    assert.ok(kind && p.length > 0);
    // The maker leads the water 30 m on beyond the border, so that its banks are cut off there as the ground is.
    // A road may touch the border, which is rounded to 0.75 m like everything else.
    assert.ok(p.every(([x, z]) => x >= X0 - 0.01 - beyond && x <= X1 + 0.01 + beyond && z >= Z0 - 0.01 - beyond && z <= Z1 + 0.01 + beyond));
  }
});
test("the correction is repeatable and quick", (t) => {
  const started = performance.now(),
    again = gradeUrban(raw.slice(), data, lots);
  t.diagnostic(`${(performance.now() - started).toFixed(0)} ms`);
  assert.deepEqual(again, now);
  assert.ok(again.every(Number.isFinite));
});
