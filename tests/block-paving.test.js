// Forecourts, entries and driveways between the regional buildings and their streets.
import test from "node:test";
import assert from "node:assert/strict";
import { blockTones, inside, meets, signedArea } from "#engine/block-paving.js";
import { paintLots, planLots } from "#engine/lot-surface.js";
import { shared } from "./overlap.mjs";

const UNIT = 150; // metres
const TOUCH = 1e-6; // map units, as crossing edges are 0 apart
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const rect = (x, z, w, d) => units([[x, z], [x + w, z], [x + w, z + d], [x, z + d]]);
const block = (x, z, w, d, h, type = 0) => ({ p: rect(x, z, w, d), h, type });
const road = (z, kind = "minor", more) => ({ kind, w: 6, p: units([[-200, z], [900, z]]), ...more });
const plan = (buildings, roads, areas = [], more) =>
  planLots({ buildings, roads, areas }, { unit: UNIT, ...more });
const shapes = ({ paving }) =>
  paving ? [...paving.fronts.map((f) => f.p), ...paving.drives, ...paving.entries] : [];
const depths = (p) => p.map(([, z]) => z * UNIT);
const shop = block(0, 0, 30, 20, 15, 2); // its south wall lies at z = 20

test("outlines meet without a margin if they have ground in common, wherever their corners are", () => {
  const box = (x0, z0, x1, z1) => rect(x0, z0, x1 - x0, z1 - z0),
    turned = (p, k) => p.map((_, i) => p[(i + k) % 4]);
  for (const [name, p, q, meet] of [
    ["a bay across a strip, with no corner in the other", box(0, 0, 5, 5), box(-9, 2, 9, 3), true], ["one corner", box(0, 0, 5, 5), box(4, 4, 9, 9), true],
    ["one within the other", box(0, 0, 5, 5), box(1, 1, 2, 2), true], ["the same", box(0, 0, 5, 5), box(0, 0, 5, 5), true], ["half of it", box(0, 0, 5, 5), box(0, 0, 5, 2.5), true],
    ["side by side", box(0, 0, 5, 5), box(5, 0, 9, 5), false], ["side by side, but for rounding", box(0, 0, 5, 5), box(4.9995, 1, 9, 4), false],
    ["corner to corner", box(0, 0, 5, 5), box(5, 5, 9, 9), false], ["apart", box(0, 0, 5, 5), box(6, 0, 9, 5), false],
  ])
    for (let k = 0; k < 4; k++) for (const [a, b] of [[p, q], [q, p], [p, q.toReversed()]]) {
      assert.equal(meets(turned(a, k), b, 0), meet, name);
      assert.equal(shared(a, b) * UNIT ** 2 > 0.01, meet, name);
    }
  assert.ok(meets(box(0, 0, 5, 5), box(6, 0, 9, 5), 1.1 / UNIT) && !meets(box(0, 0, 5, 5), box(6, 0, 9, 5), 0.9 / UNIT));
});

test("a shop gets a forecourt and an entry up to the kerb", () => {
  const [{ paving }] = plan([shop], [road(35)]);
  assert.equal(paving.fronts.length, 1);
  assert.equal(paving.entries.length, 1);
  assert(paving.islands.length);
  for (const p of [paving.fronts[0].p, paving.entries[0]]) {
    // The asphalt begins at 32, the pavement at 30.
    const far = Math.max(...depths(p));
    assert(far >= 30 && far < 32, `${far}`);
    assert(Math.min(...depths(p)) > 20);
  }
});

test("a forecourt follows a slanted street", () => {
  const slanted = { kind: "minor", w: 6, p: units([[-30, 30], [60, 42]]) };
  const [{ paving }] = plan([shop], [slanted]);
  const far = depths(paving.fronts[0].p).sort((a, b) => b - a);
  assert(far[0] - far[1] > 2);
});

test("use sets the way in", () => {
  const roads = [road(34)]; // too near for a car park in front
  const [home] = plan([block(0, 0, 50, 14, 60, 1)], roads),
    [works] = plan([block(0, 0, 60, 20, 9, 3)], roads);
  assert(!home.paving.fronts.length && home.paving.entries.length && home.paving.islands.length === 2);
  assert(!works.paving.fronts.length && works.paving.drives.length);
});

test("nothing leads to railways, bridges, footpaths or remote streets", () => {
  for (const r of [road(35, "rail"), road(35, "motorway"), road(35, "path"), road(35, "minor", { bridge: true }), road(90)])
    assert.equal(shapes(plan([shop], [r])[0]).length, 0, `${r.kind} ${r.bridge}`);
  // Nor across a railway to the street behind.
  assert.equal(shapes(plan([shop], [road(30, "rail"), road(42)])[0]).length, 0);
});

test("water, green, landmarks, buildings and steep ground stay clear", () => {
  const roads = [road(40)],
    strip = rect(-50, 26, 150, 5);
  const crosses = (lot, p) => shapes(lot).some((s) => meets(s, p, TOUCH));
  for (const kind of ["water", "park", "pitch"])
    assert(!crosses(plan([shop], roads, [{ kind, rings: [strip] }])[0], strip), kind);
  const site = [-1, 1, 26 / UNIT, 31 / UNIT];
  assert(!crosses(plan([shop], roads, [], { sites: [site] })[0], strip));
  const kiosk = block(12, 26, 6, 4, 4);
  for (const lot of plan([shop, kiosk], roads))
    for (const b of [shop, kiosk]) assert(!crosses(lot, b.p));
  assert(plan([shop], roads, [], { ground: (x) => x * 0.3 }).every((l) => !l.paving));
});

test("shops without a mapped block share one ground, and a block has its own", () => {
  const row = [0, 1, 2, 3, 4, 5].map((i) => block((i % 3) * 16, i < 3 ? 0 : 16, 12, 12, 15, 2)),
    filled = (lots) => lots.filter(({ layers }) => layers.some((l) => l.layer === "block")).length;
  assert.equal(filled(plan(row, [])), row.length);
  assert.equal(filled(plan([shop], [])), 0, "A lone building");
  // Whatever its lots painted there would be another surface on that of the block.
  for (const lot of plan(row, [], [{ kind: "commercial", rings: [rect(-100, -100, 400, 400)] }]))
    assert.deepEqual(lot.layers.map((l) => l.layer), ["apron"]);
});

const street = () =>
  Array.from({ length: 40 }, (_, i) =>
    block((i % 20) * 40, i < 20 ? 0 : 60, 30, 20, i % 3 ? 15 : 60, i % 3 ? 2 : 1),
  );

test("the plan is deterministic, inside its box and wound one way", () => {
  const lots = plan(street(), [road(40)]);
  assert.deepEqual(plan(street(), [road(40)]), lots);
  assert(lots.filter((l) => l.paving).length > 30);
  for (const lot of lots)
    for (const p of shapes(lot)) {
      assert(signedArea(p) > 0);
      const [a, b, c, d] = lot.box;
      assert(p.every(([x, z]) => x > a && x < b && z > c && z < d));
    }
  const fronts = lots.flatMap((l) => l.paving?.fronts.map((f) => f.p) ?? []);
  fronts.forEach((p, i) => fronts.slice(i + 1).forEach((q) => assert(!meets(p, q, TOUCH))));
  for (const { pad } of lots)
    if (pad) for (const p of fronts) assert(!meets(p, pad.outline, TOUCH) && !inside([p], pad.bed[0]));
});

test("baked and live tiles share batched paint, the overview less of it", () => {
  const map = { buildings: street(), roads: [road(40)], areas: [] };
  function tones(detailed) {
    const seen = [];
    const ctx = new Proxy({}, {
      get: (own, key) => own[key] ?? (() => key === "fill" && seen.push(own.fillStyle)),
    });
    paintLots(ctx, map, { rect: [-2, -2, 12, 6], unit: UNIT, detailed });
    return seen;
  }
  const near = tones(true),
    far = tones(false);
  for (const list of [near, far])
    assert.equal(list.filter((t) => t === blockTones.shop).length, 1, "One path for all");
  assert(near.includes(blockTones.entry) && !far.includes(blockTones.entry));
});

test("no tone reads as water", () => {
  for (const tone of Object.values(blockTones)) {
    // The ground shader takes b - r from 0.1 in linear light for water.
    const [r, , b] = tone.match(/\w\w/g).map((n) => ((parseInt(n, 16) / 255 + 0.055) / 1.055) ** 2.4);
    assert(b - r < 0.05, tone);
  }
});
