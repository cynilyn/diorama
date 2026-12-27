// Towns from the smallest to the largest size that a plan may have.
import assert from "node:assert/strict";
import test from "node:test";
import { filesOf } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

for (const size of [300, 380, 400, 500, 1000, 1500])
  test(`a town of ${size} m has whole chunks with a whole number of heights`, () => {
    const h = size / 2,
      lines = Array.from({ length: Math.floor(size / 160) }, (_, i) => -h + 100 + i * 150);
    const { region } = filesOf(plain({
      size,
      zoneAt: ([x]) => (x < 0 ? "villa" : "farm"),
      streets: [
        ...lines.map((n) => ({ kind: "minor", p: [[-h, n], [h, n]] })),
        ...lines.map((n) => ({ kind: "tertiary", lanes: 2, w: 9, p: [[n, -h], [n, h]] })),
      ],
    }));
    const { terrain, chunks: [across, down], bounds } = region;
    assert.equal(across, down);
    assert.ok(size / across <= 150 && size / across > 74, `${size / across} m`);
    assert.equal((terrain.cols - 1) % across, 0);
    assert.ok(Math.abs((terrain.cols - 1) * terrain.spacing - (bounds[1] - bounds[0])) < 1e-9);
    assert.equal(Buffer.from(terrain.data, "base64").length, terrain.cols * terrain.rows * 2);
    assert.ok(region.buildings.count > size / 10, `${region.buildings.count}`);
  });
