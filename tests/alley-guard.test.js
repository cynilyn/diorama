import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onLotWays } from "#engine/alley-guard.js";
import { boxOf } from "#engine/block-paving.js";
import { PARKS_OUTSIDE } from "#engine/car-park-rules.js";
import { paintLots, plannedLots } from "#engine/lot-surface.js";

const UNIT = 150; // metres
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const block = (x, z) => ({
  p: units([[x, z], [x + 50, z], [x + 50, z + 14], [x, z + 14]]), h: 60, type: 1, parking: PARKS_OUTSIDE,
});
const town = (buildings) => ({
  buildings,
  areas: [],
  roads: [-36, 50].map((z) => ({ kind: "residential", w: 6, p: units([[-60, z], [900, z]]) })),
});
const plotAt = ([x, z], length, width, turn = 0) => ({
  x, z, c: Math.cos(turn), s: Math.sin(turn), a: length / 2 / UNIT, b: width / 2 / UNIT,
});
const middle = (p) => {
  const [x0, x1, z0, z1] = boxOf(p);
  return [(x0 + x1) / 2, (z0 + z1) / 2];
};
/** Plans the lots as the overview does, looking at an empty corner. */
function paint(map) {
  const ctx = new Proxy({}, { get: (o, key) => o[key] ?? (() => {}) });
  paintLots(ctx, map, { rect: [90, 90, 1, 1], unit: UNIT, detailed: false });
  return plannedLots(map);
}

test("car parks, driveways and entries are kept free", () => {
  const map = town(Array.from({ length: 10 }, (_, i) => block(i * 90, 0)));
  const lots = paint(map);
  assert.equal(paint(map), lots, "The plan is made twice");
  const ways = {
    pads: lots.flatMap(({ pad }) => (pad ? [pad.outline] : [])),
    drives: lots.flatMap(({ paving }) => paving?.drives ?? []),
    entries: lots.flatMap(({ paving }) => paving?.entries ?? []),
  };
  for (const [kind, shapes] of Object.entries(ways)) {
    assert.ok(shapes.length, `No ${kind} to test`);
    for (const p of shapes)
      for (const turn of [0, 0.6, Math.PI / 2])
        for (const [length, width] of [[1, 1], [16, 2.4], [90, 60]]) // within, across, around
          assert.ok(onLotWays(map, plotAt(middle(p), length, width, turn), UNIT), `${kind} ${length}`);
  }
  assert.equal(onLotWays(map, plotAt([3, 3], 6, 1.4), UNIT), false);
});

test("a turned plot is measured by its outline, once the lots are painted", () => {
  const map = town([block(0, 0)]);
  // Asked before the first paint, which must not stick.
  assert.equal(plannedLots(map), undefined);
  assert.equal(onLotWays(map, plotAt([25 / UNIT, 7 / UNIT], 90, 90), UNIT), false);
  const [{ paving }] = paint(map);
  const [entry] = paving.entries;
  const [, x1, z0, z1] = boxOf(entry),
    away = z0 > 0 ? 1 : -1; // from the house to the street
  /** A hedge across the outer corner of the entry, its near side `d` metres away. */
  const beside = (d) => {
    const out = (d + 1.2) / Math.SQRT2 / UNIT;
    return plotAt([x1 + out, (away > 0 ? z1 : z0) + away * out], 16, 2.4, (-away * Math.PI) / 4);
  };
  assert.equal(onLotWays(map, beside(0.6), UNIT), false);
  assert.equal(onLotWays(map, beside(0.1), UNIT), true);
  assert.equal(onLotWays(map, beside(-0.5), UNIT), true);
});

test("the planting asks before it builds", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/neighborhood.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("function plantAlleys("));
  const at = ["of alleyPlaces(", "if (onLotWays(map, plot, UNIT)) continue;", "build(plot"].map(
    (text) => body.indexOf(text),
  );
  assert.ok(at.every((n) => n > 0), `${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
});
