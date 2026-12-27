// Inferred plots between the mapped buildings and streets of built-up places.
import test from "node:test";
import assert from "node:assert/strict";
import { boxOf, createIndex, gap, inside, meets, signedArea } from "#engine/block-paving.js";
import { EDGE, WALL, clearance, planUrbanBlocks } from "#engine/urban-blocks.js";

const UNIT = 150; // metres
const TOUCH = 1e-9;
const KINDS = ["residential", "commercial", "industrial", "office", "mixed"];
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const rect = (x, z, w, d) => units([[x, z], [x + w, z], [x + w, z + d], [x, z + d]]);
const house = (x, z, more) => ({ p: rect(x, z, 14, 12), h: 6, type: 0, ...more });
const road = (points, kind = "minor", w = 6) => ({ kind, w, bridge: false, p: units(points) });
const zone = (kind, ...at) => ({ kind, rings: [rect(...at)] });
/** Two rows of houses along a street, with a gap of 60 m in the middle of each. */
const village = (more = {}) => ({
  buildings: [0, 30, 60, 150, 180, 210].flatMap((x) => [house(x, 0), house(x, 50)]),
  roads: [road([[-20, 31], [250, 31]])],
  areas: [], streams: [],
  ...more,
});
const plan = (map, more) => planUrbanBlocks(map, { unit: UNIT, ...more });
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * UNIT;

/** Everything that a plot has no right to touch, found without the grid of the planner. */
function faults(map, blocks, sites = []) {
  const lines = createIndex(), solids = createIndex(), bad = [];
  const line = (a, b, metres, what) => lines.add(boxOf([a, b], metres / UNIT), { a, b, metres, what });
  function solid(rings, metres, what) {
    solids.add(boxOf(rings[0]), { rings, what });
    for (const p of rings) p.forEach((a, i) => line(a, p[(i + 1) % p.length], metres, what));
  }
  const free = ["residential", "industrial", "commercial", "hospital", "farmland"];
  for (const { kind, rings } of map.areas) if (!free.includes(kind)) solid(rings, EDGE, kind);
  for (const [a, b, c, d] of sites) solid([[[a, c], [b, c], [b, d], [a, d]]], EDGE, "site");
  for (const { p } of map.buildings) solid([p], WALL, "building");
  for (const r of map.roads)
    for (let i = 1; i < r.p.length; i++) line(r.p[i - 1], r.p[i], clearance(r), r.kind);
  for (const s of map.streams)
    for (let i = 1; i < s.p.length; i++) line(s.p[i - 1], s.p[i], s.w / 2, "stream");
  for (const { p, box } of blocks) {
    for (const s of solids.near(box)) if (p.some((q) => inside(s.rings, q))) bad.push(s.what);
    for (const { a, b, metres, what } of lines.near(box))
      if (inside([p], a) || p.some((q, i) => gap(q, p[(i + 1) % 4], a, b) * UNIT < metres - 1e-6))
        bad.push(what);
  }
  return bad;
}
function overlaps(blocks) {
  const index = createIndex();
  let count = 0;
  for (const block of blocks) {
    for (const other of index.near(block.box)) if (meets(block.p, other.p, TOUCH)) count++;
    index.add(block.box, block);
  }
  return count;
}
function wellFormed(blocks) {
  for (const { p, box, kind, source, seed } of blocks) {
    assert.equal(p.length, 4);
    assert(Math.abs(signedArea(p)) * UNIT * UNIT > 80);
    assert(length(p[0], p[1]) >= length(p[1], p[2]) - 1e-6, "The longest side comes first");
    assert.deepEqual(box, boxOf(p));
    assert(KINDS.includes(kind) && source === "inferred" && Number.isInteger(seed));
  }
}

test("gaps in a village become plots along the street", () => {
  const map = village(),
    before = JSON.stringify(map),
    blocks = plan(map);
  assert(blocks.length >= 2, `${blocks.length}`);
  wellFormed(blocks);
  assert.deepEqual(faults(map, blocks), []);
  assert.equal(overlaps(blocks), 0);
  assert(blocks.every((b) => b.kind === "residential"));
  assert.deepEqual(plan(map), blocks);
  assert.equal(JSON.stringify(map), before);
});

test("plots turn with a slanted street", () => {
  const turn = ([x, z]) => [x * 0.8 - z * 0.6, x * 0.6 + z * 0.8];
  const map = village();
  for (const item of [...map.buildings, ...map.roads]) item.p = item.p.map(turn);
  const blocks = plan(map);
  assert(blocks.length >= 2);
  for (const { p: [a, b] } of blocks) {
    const along = (Math.abs((b[0] - a[0]) * 0.8 + (b[1] - a[1]) * 0.6) * UNIT) / length(a, b);
    assert(along > 0.999 || along < 0.001, `${along}`);
  }
  assert.deepEqual(faults(map, blocks), []);
});
test("green, water, fields, railways and landmarks stay clear", () => {
  const whole = [-50, -50, 400, 200];
  for (const kind of ["park", "wood", "water", "pitch", "farmland", "school"])
    assert.deepEqual(plan(village({ areas: [zone(kind, ...whole)] })), [], kind);
  assert(plan(village({ areas: [zone("farmland", ...whole), zone("residential", ...whole)] })).length);
  const site = [100, 120, -5, 15].map((n) => n / UNIT);
  const map = village({
    areas: [zone("water", 105, 52, 4, 4)], // smaller than a plot
    streams: [{ w: 3, p: units([[90, 45], [90, 70]]) }],
  });
  map.roads.push(road([[128, -20], [132, 80]], "rail", 5));
  const blocks = plan(map, { sites: [site] });
  assert.deepEqual(faults(map, blocks, [site]), []);
});

test("mapped zones and neighbours set the use", () => {
  const whole = [-50, -50, 400, 200];
  for (const kind of ["commercial", "industrial"])
    assert(plan(village({ areas: [zone(kind, ...whole)] })).every((b) => b.kind === kind), kind);
  const like = (more) => {
    const map = village();
    map.buildings = map.buildings.map((b) => ({ ...b, ...more }));
    return new Set(plan(map).map((b) => b.kind));
  };
  assert.deepEqual([...like({ type: 3 })], ["industrial"]);
  assert.deepEqual([...like({ type: 2 })], ["commercial"]);
  assert.deepEqual([...like({ h: 15 })], ["mixed"]);
});
