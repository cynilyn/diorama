// The fishing boats in the harbour of a southern town, which once were those of Korea with lamps for squid.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example } from "./examples.mjs";

registerTown(example("portolume"));
const { addFishingBoat } = await import("#engine/quays.js");

test("boats by a warm sea are pointed at both ends, and every face of their spars looks outwards", () => {
  const unit = 150, vertical = 1.65 / unit;
  for (const long of [8, 10, 12, 15]) for (let i = 0; i < 6; i++) {
    const points = [], outlines = [], [x, z, a] = [i * 0.7, i * 0.3, i],
      batch = { index: [], push: (...o) => points.push(o) - 1, add: (outline) => outlines.push(outline) };
    addFishingBoat(batch, x, 0, z, [Math.cos(a), Math.sin(a)], long, { unit, vertical });
    const along = outlines[1].map(([p, q]) => ((p - x) * Math.cos(a) + (q - z) * Math.sin(a)) * unit).sort((p, q) => p - q);
    assert.ok(Math.abs(along[0] + long / 2) < 0.01 && along[1] - along[0] > 0.05 * long && along.at(-1) - along.at(-2) > 0.05 * long, `${along.map((n) => n.toFixed(1))}`);
    assert.ok(batch.index.length > 60);
    for (let k = 0; k < batch.index.length; k += 3) {
      const [p, q, r] = [0, 1, 2].map((n) => points[batch.index[k + n]]),
        [u, v] = [q, r].map((o) => [0, 1, 2].map((n) => o[n] - p[n])),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      if (Math.hypot(...n) > 1e-9) assert.ok(n[0] * p[3] + n[1] * p[4] + n[2] * p[5] > 0);
    }
  }
});
