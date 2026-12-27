// People get into the house of a driving range on any slope: its door is where the ground is highest,
// and steps lead up to it where that is still too low.
import assert from "node:assert/strict";
import test from "node:test";
import { addRange, planRanges } from "#engine/driving-range.js";
import { rectangle } from "#maker/geometry.mjs";

const unit = 150,
  p = rectangle(0, 0, 50, 100).map((q) => q.map((n) => n / unit)),
  box = [-25, 25, -50, 50].map((n) => n / unit);

/** The lowest top of a step or the sill, in metres above the ground at it, for land that rises by `x` and `z` per metre. */
function sill([x, z]) {
  const solids = [],
    ground = (a, b) => (a * x + b * z) + 1,
    batch = { add: (ring, low, high) => solids.push({ ring, low, high }) };
  const [range] = planRanges([{ p, box }], [], unit);
  addRange(batch, { ...range, nets: [] }, { ground, unit, vertical: 1 / unit });
  const middle = ({ ring }) => [0, 1].map((k) => ring.reduce((sum, q) => sum + q[k], 0) / 4),
    wide = ({ ring: [a, b] }) => Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
    steps = solids.filter((o) => Math.abs(wide(o) - 3.6) < 0.01),
    roof = solids.find((o) => Math.abs(wide(o) - 4.8) < 0.01),
    over = (o) => (o.high - ground(...middle(o))) * unit;
  assert.ok(roof, "a roof over the door");
  return { steps: steps.length, last: steps.length ? Math.min(...steps.map(over)) : (roof.low - ground(...middle(roof))) * unit - 2.9 };
}

test("the door of a driving range is reached from the ground", () => {
  assert.equal(sill([0, 0]).steps, 0);
  let climbed = 0;
  for (const slope of [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06], [0.05, 0.05], [-0.05, 0.05], [0, 0.12], [0, -0.12], [0.06, 0.08], [0.06, -0.08], [0.12, 0], [-0.12, 0]]) {
    const { steps, last } = sill(slope);
    climbed += steps;
    assert.ok(last < 0.2, `${slope}: ${last.toFixed(2)} m above the ground with ${steps} steps`);
  }
  assert.ok(climbed > 3);
});
