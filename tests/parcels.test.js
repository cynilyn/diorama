// Every building of a block has its own piece of ground, and these meet without a gap.
import assert from "node:assert/strict";
import test from "node:test";
import { inside, signedArea } from "#engine/block-paving.js";
import { paintParcels, parcelTones, planParcels } from "#engine/parcels.js";

const unit = 150,
  rect = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map((q) => q.map((n) => n / unit)),
  area = (kind, ...at) => ({ kind, rings: [rect(...at)] }),
  house = (x, z, more) => ({ p: rect(x, z, 8, 8), h: 6, type: 0, ...more }),
  street = (kind, w, ...p) => ({ kind, w, p: p.map((q) => q.map((n) => n / unit)) });
const mapOf = (more) => ({ areas: [area("residential", 0, 0, 60, 60)], roads: [], buildings: [house(10, 10), house(26, 10), house(10, 28)], ...more }),
  within = (parcels, x, z) => parcels.filter(({ p }) => inside([p], [x / unit, z / unit]));

test("parcels meet halfway between two houses, and none lies on another", () => {
  const parcels = planParcels(mapOf(), { unit });
  assert.equal(parcels.length, 3);
  assert.deepEqual([[21.5, 14], [22.5, 14]].map(([x, z]) => parcels.indexOf(within(parcels, x, z)[0])), [0, 1]);
  assert.deepEqual([[14, 22.5], [14, 23.5]].map(([x, z]) => parcels.indexOf(within(parcels, x, z)[0])), [0, 2]);
  for (let x = 0.3; x < 60; x += 0.7) for (let z = 0.3; z < 60; z += 0.7) assert.ok(within(parcels, x, z).length < 2, `${x}, ${z}`);
  // Each has its house in it, and turned houses too.
  for (const buildings of [mapOf().buildings, [house(10, 10), { ...house(0, 0), p: [[30, 12], [36, 18], [30, 24], [24, 18]].map((q) => q.map((n) => n / unit)) }]])
    planParcels(mapOf({ buildings }), { unit }).forEach(({ p }, i) => {
      for (const [x, z] of buildings[i].p) {
        const c = [0, 1].map((k) => buildings[i].p.reduce((sum, q) => sum + q[k], 0) / 4);
        assert.ok(inside([p], [x + (c[0] - x) * 0.01, z + (c[1] - z) * 0.01]));
      }
    });
});

test("a parcel ends at a street, at the edge of its block and at a park", () => {
  const road = street("minor", 6, [0, 24], [60, 24]),
    parcels = planParcels(mapOf({ roads: [road], buildings: [house(10, 10)], areas: [area("residential", 4, 0, 56, 60), area("park", 22, 0, 20, 20)] }), { unit }),
    [xs, zs] = [0, 1].map((k) => parcels[0].p.map((q) => q[k] * unit));
  assert.ok(Math.min(...xs) > 3.99 && Math.max(...xs) < 22.01 && Math.min(...zs) >= -1.01 && Math.max(...zs) < 21.01, `${xs}, ${zs}`);
  assert.equal(planParcels(mapOf({ areas: [area("wood", 0, 0, 60, 60)] }), { unit }).length, 0, "only in blocks");
});

test("what a parcel is paved with follows from its use", () => {
  const uses = (more) => planParcels(mapOf(more), { unit }).map(({ use }) => use);
  assert.deepEqual(uses({ buildings: [house(10, 10), house(26, 10, { h: 13 }), house(10, 28, { type: 2 }), house(28, 28, { known: { kind: "civic" } })] }), ["home", "flats", "shop", "known"]);
  assert.deepEqual(uses({ areas: [area("commercial", 0, 0, 60, 60)] }), ["town", "town", "town"]);
  const gardens = [{ p: rect(28, 28, 10, 8), kind: "crops" }];
  assert.deepEqual(planParcels(mapOf(), { unit, gardens }).map(({ use }) => use), ["home", "home", "home", "crops"]);
});

test("no tone is taken for water, and none in an old quarter for flagstones", () => {
  const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  for (const [use, tones] of Object.entries(parcelTones)) for (const tone of [tones].flat()) {
    const [r, , b] = linear(tone);
    assert.ok(b - r < 0.08, `${use} ${tone}`);
    // Stone is a warm grey in the ground shader of region.js, and brick far warmer.
    if (!["town", "crops", "seam"].includes(use)) assert.ok(r - b < 0.025 || (r - b) / r > 0.4, `${use} ${tone}: ${r - b}`);
  }
});

test("painting them leaves the lines out from afar, and paints nothing but lines for whoever plants the beds", () => {
  const parcels = planParcels(mapOf(), { unit }),
    calls = [],
    ctx = new Proxy({}, { get: (own, name) => own[name] ?? ((...args) => calls.push([name, ...args])), set: (own, name, value) => ((own[name] = value), true) }),
    painted = (options) => {
      calls.length = 0;
      paintParcels(ctx, parcels, [0, 0, 1, 1], { unit, ...options });
      return ["fill", "stroke"].map((name) => calls.filter(([own]) => own === name).length);
    };
  assert.deepEqual([painted({}).at(-1), painted({ detailed: false }).at(-1)], [1, 0]);
  assert.ok(painted({ detailed: false })[0] > 0);
  assert.deepEqual(painted({ bare: { tone: "#888888", wide: 1.2 } }), [0, 1]);
  assert.ok(parcels.every(({ p }) => Math.abs(signedArea(p)) * unit * unit > 30));
});
