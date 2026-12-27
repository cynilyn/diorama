// Which ground of the yards may be planted: read back from what the lots paint.
import test from "node:test";
import assert from "node:assert/strict";
import { blockTones } from "#engine/block-paving.js";
import { CEMENT, gardenTones, lotLand } from "#engine/block-ground.js";
import { lotTones } from "#engine/lot-surface.js";
import { groundOf, LAWN, NONE, PAVED } from "#engine/yard-cover.js";

const rgb = (tone) => tone.match(/\w\w/g).map((n) => parseInt(n, 16));
const kind = (tone) => groundOf(...rgb(tone), 255);

test("the tones of lots, blocks and beds tell lawn from paving", () => {
  for (const tone of [lotTones.garden, gardenTones.lawn])
    assert.equal(kind(tone), LAWN, tone);
  for (const tone of [lotTones.court, lotTones.plaza, lotTones.paving, lotTones.walk, blockTones.town, lotLand.residential, lotLand.commercial])
    assert.equal(kind(tone), PAVED, tone);
  // Asphalt, and nothing at all.
  // Nor may a bed cover the brick of the walks, or lie in the cement between old houses.
  for (const tone of [CEMENT, lotTones.pad, "#888888", blockTones.drive, blockTones.entry]) assert.equal(kind(tone), NONE, tone);
  assert.equal(groundOf(...rgb(lotTones.garden), 90), NONE);
});


test("beds and gardens have their lawn on the left of their outline, where d-greens.js plants the rim", async () => {
  const { bedOf } = await import("#engine/block-ground.js"),
    { planBeds } = await import("#engine/yard-beds.js"),
    [wide, deep, density] = [120, 120, 60],
    codes = new Uint8Array(wide * deep).map((_, n) => (n % wide > 1 && n % wide < wide - 2 && n > 2 * wide && n < wide * (deep - 2) && !(Math.hypot((n % wide) - 60, Math.floor(n / wide) - 60) < 9) ? PAVED : NONE)),
    yard = { codes, wide, deep, density, rect: [0, 0, 2, 2] },
    beds = planBeds(yard),
    lawn = (x, z) => yard.codes[Math.floor(z * density) * wide + Math.floor(x * density)] === LAWN;
  assert.ok(beds.length > 0);
  for (const ring of beds) {
    let right = 0, left = 0;
    for (let i = 0; i < ring.length; i += 2) {
      const [x, z, u, v] = [0, 1, 2, 3].map((k) => ring[(i + k) % ring.length]), l = Math.hypot(u - x, v - z) || 1,
        on = (side) => lawn((x + u) / 2 - (side * (v - z) * 0.012) / l, (z + v) / 2 + (side * (u - x) * 0.012) / l);
      right += on(1);
      left += on(-1);
    }
    assert.ok(left > 4 * right, `${right} on the right, ${left} on the left`);
  }
  const twice = (ring) => ring.reduce((sum, _, i) => (i % 2 ? sum : sum + ring[i] * ring[(i + 3) % ring.length] - ring[(i + 2) % ring.length] * ring[i + 1]), 0);
  assert.ok(twice(bedOf({ p: [[0, 0], [2, 0], [2, 1], [0, 1]] })) < 0);
});
