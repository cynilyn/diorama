// The rules that fill an invented town, on blocks of a few lines. The towns themselves are in
// plan.test.js and noeulpo.test.js.
import assert from "node:assert/strict";
import test from "node:test";
import { along, areaOf, boxAround, cut, gap, inside, lengthOf, randomizer, randomizerAt, rectangle, toLine } from "#maker/geometry.mjs";
import { lotsOf, roomOn, shaped } from "#maker/lots.mjs";
import { blocksOf, divide, join, knot } from "#maker/streets.mjs";
import { bridged, zonesOf } from "#maker/town.mjs";
import { bedOf, shoresOf, streamOf } from "#maker/water.mjs";

const line = (...p) => ({ p });
const sizes = (rings) => rings.map((p) => Math.abs(areaOf(p)));
const sum = (list) => list.reduce((a, b) => a + b, 0);
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test("streets that cross enclose blocks, and one that ends in the open divides nothing", () => {
  const edge = line([0, 0], [100, 0], [100, 80], [0, 80], [0, 0]);
  const streets = [line([0, 30], [100, 30]), line([40, 0], [40, 80])],
    blind = line([70, 30], [70, 60]);
  const blocks = blocksOf(knot([edge, ...streets, blind]));
  assert.deepEqual(sizes(blocks).map(Math.round).sort((a, b) => a - b), [1200, 1800, 2000, 3000]);
  assert.ok(blocks.every((ring) => areaOf(ring) > 0), "all run the same way round");
});

test("an end that nearly reaches a street is joined to it, a distant one is not", () => {
  const [, short, far] = join([line([0, 0], [100, 0]), line([50, 5], [50, 60]), line([80, 20], [80, 60])], 7);
  assert.deepEqual(short.p[0], [50, 0]);
  assert.deepEqual(far.p[0], [80, 20]);
});

test("lanes divide a block into parts of about the size asked for, around what is kept", () => {
  const ring = rectangle(0, 0, 240, 120, 12),
    keep = rectangle(20, 5, 60, 40, 12);
  for (const seed of [1, 2, 3, 4]) {
    const lanes = [];
    const parts = divide(ring, { size: 2000 }, { rand: randomizer(seed), lanes, keeps: [keep] });
    near(sum(sizes(parts)), 240 * 120, 1);
    assert.ok(parts.length >= 5 && lanes.length >= 4, `${parts.length} parts, ${lanes.length} lanes`);
    for (const { p } of lanes)
      for (let s = 0; s <= lengthOf(p); s += 2) assert.ok(!inside(keep, along(p, s)), "a lane runs through a market");
  }
  const lanes = [];
  assert.equal(divide(rectangle(0, 0, 40, 40), { size: 2000 }, { rand: randomizer(1), lanes }).length, 1);
  assert.equal(lanes.length, 0);
});

test("a lane keeps away from the railway or the shore that ends its block", () => {
  const ring = rectangle(0, 0, 200, 70),
    wall = [[-100, 35], [100, 35]],
    lanes = [];
  for (const stop of [13, 22]) {
    lanes.length = 0;
    divide(ring, { size: 1800, blind: 0 }, { rand: randomizer(5), lanes, walls: [{ p: wall, stop }] });
    assert.ok(lanes.length > 2);
    for (const { p } of lanes) assert.ok([p[0], p.at(-1)].every((q) => toLine(wall, q).d > stop - 4), JSON.stringify(p));
  }
});

test("no lane climbs too much, and a block that leaves no room for one stays whole", () => {
  const ring = rectangle(0, 0, 200, 70),
    lanes = [];
  // Steep in the west, so that lanes are left in the east alone.
  const climbs = (p) => p.some(([x]) => x < 0);
  divide(ring, { size: 1800 }, { rand: randomizer(5), lanes, unfit: climbs });
  assert.ok(lanes.length >= 2);
  for (const { p } of lanes) assert.ok(!climbs(p), JSON.stringify(p));
  assert.deepEqual(divide(ring, { size: 1800 }, { rand: randomizer(5), lanes: [], unfit: () => true }), [ring]);
});

test("the numbers of a place are its own, evenly spread and the same every time", () => {
  const firsts = [];
  for (let x = -300; x < 300; x += 11) for (let z = -300; z < 300; z += 13) firsts.push(randomizerAt(7, [x, z])());
  for (let n = 0; n < 10; n++) near(firsts.filter((r) => Math.floor(r * 10) === n).length / firsts.length, 0.1, 0.025);
  assert.ok(new Set(firsts).size > 0.99 * firsts.length);
  assert.equal(randomizerAt(7, [12, -40])(), randomizerAt(7, [12.04, -40.04])(), "a hair does not matter");
  assert.notEqual(randomizerAt(7, [12, -40])(), randomizerAt(8, [12, -40])());
});

test("a block has the use of most of its ground, also where its middle lies outside of it", () => {
  // The middle of a crescent is where the town is, and not where the river bank is.
  const arc = (r) => Array.from({ length: 13 }, (_, i) => [r * Math.cos((i * Math.PI) / 12), r * Math.sin((i * Math.PI) / 12)]),
    crescent = [...arc(100), ...arc(80).reverse()];
  const zoneAt = (q) => (Math.hypot(...q) < 79 ? "villa" : "farm");
  assert.deepEqual(zonesOf(crescent, zoneAt).map(([zone]) => zone), ["farm"]);
  const [[most, many], [other, few]] = zonesOf(rectangle(0, 0, 100, 40), ([x]) => (x < -20 ? null : "old"));
  assert.deepEqual([most, other], ["old", null]);
  near(few.length / (few.length + many.length), 0.3, 0.05);
  assert.equal(zonesOf(rectangle(0, 0, 2, 2), () => "old")[0][0], "old", "a scrap has one as well");
});

test("a street has a bridge wherever it crosses water, long enough for the bed", () => {
  const river = streamOf({ kind: "river", p: [[-50, 0], [50, 0]], w: 20 }),
    brook = streamOf({ kind: "stream", p: [[-50, 80], [50, 80]] }),
    road = { kind: "minor", w: 6, p: [[0, -60], [0, 40], [0, 140]] };
  const parts = bridged(road, [river, brook]);
  assert.deepEqual(parts.map(({ bridge }) => bridge), [false, true, false, true, false]);
  near(sum(parts.map(({ p }) => lengthOf(p))), 200);
  parts.slice(1).forEach(({ p }, i) => assert.ok(gap(parts[i].p.at(-1), p[0]) < 1e-9, "the parts meet"));
  const [, over, , small] = parts;
  assert.deepEqual([over.p[0][1], over.p.at(-1)[1]], [-river.span, river.span]);
  assert.ok(river.span > river.reach, "it ends on the level ground beyond the bank");
  near(lengthOf(small.p), 2 * brook.span);
  for (const { p, bridge } of parts) if (!bridge) for (let s = 0; s <= lengthOf(p); s += 1) for (const water of [river, brook]) near(bedOf(water)(along(p, s)), 0);
  // At a slant it is longer, and it may begin where the street does.
  const [slant] = bridged({ ...road, p: [[-60, -60], [60, 60]] }, [river]).filter(({ bridge }) => bridge);
  near(lengthOf(slant.p), 2 * river.span * Math.SQRT2, 1e-6);
  assert.deepEqual(bridged({ ...road, p: [[0, -5], [0, 90]] }, [river]).map(({ bridge }) => bridge), [true, false]);
  assert.equal(bridged({ ...road, kind: "path" }, [river]).length, 1);
  // Two that would touch are one.
  assert.equal(bridged(road, [river, streamOf({ kind: "stream", p: [[-50, 25], [50, 25]] })]).filter(({ bridge }) => bridge).length, 1);
});

test("the bed of a river is level below all of its water, and the ground is whole again at its bridges", () => {
  const river = streamOf({ kind: "river", p: [[-60, -20], [0, 10], [60, -20]], w: 18 }),
    bed = bedOf(river),
    shores = shoresOf(river);
  assert.equal(river.deep, 2.6);
  for (const q of shores) near(bed(q), 2.6, 0.01);
  assert.ok(areaOf(shores) > 0);
  // Sand lies along one bank and then along the other, so it is narrower here and there, but never wider.
  const wide = areaOf(shores) / lengthOf(river.p);
  assert.ok(wide > 14 && wide < 18.1, `${wide}`);
  near(bed(along(river.p, 60)), 2.6);
  for (const [x, z] of [[0, 60], [30, 60]]) assert.equal(bed([x, z]), 0);
  assert.equal(bedOf(streamOf({ kind: "stream", p: river.p, deep: 0 }))([0, 10]), 0, "one that the plan digs by itself");
});

test("a bent block is cut along its longest part", () => {
  // A hook, whose middle line leaves it and enters again.
  const hook = [[0, 0], [100, 0], [100, 60], [80, 60], [80, 20], [20, 20], [20, 40], [0, 40]];
  const { rings, chord } = cut(hook, [50, 30], [1, 0]);
  near(sum(sizes(rings)), Math.abs(areaOf(hook)), 1e-6);
  assert.equal(rings.length, 2);
  near(lengthOf(chord), 20);
});

test("lots share the block between them", () => {
  const block = rectangle(10, -20, 90, 36, 25),
    lots = lotsOf(block, { wide: 12, deep: 16 }, randomizer(9));
  near(sum(sizes(lots)), 90 * 36, 1);
  assert.ok(lots.length >= 10 && lots.length <= 20, `${lots.length}`);
  for (const lot of lots) assert.ok(boxAround(lot).long < 26);
});

test("a house stands square to its street, within its lot and clear of what is taken", () => {
  const street = [[-50, 0], [50, 10]],
    lot = [[-8, 2], [8, 3.6], [6.4, 19], [-9.4, 17.4]],
    taken = [4, 14];
  const room = roomOn(lot, { street, sizes: [[5, 11], [5, 12]], side: 0.5, free: (q) => Math.hypot(q[0] - taken[0], q[1] - taken[1]) > 3 });
  const [a, b, c] = room.p;
  near(((b[0] - a[0]) * 100 + (b[1] - a[1]) * 10) / Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(100, 10), 1e-6);
  assert.ok(room.wide >= 5 && room.wide <= 11 && room.deep >= 5 && room.deep <= 12);
  assert.ok(room.p.every((q) => inside(lot, q)) && !inside(room.p, taken));
  assert.ok(toLine(street, a).d < toLine(street, c).d, "its front comes first");
  assert.equal(roomOn(lot, { street, sizes: [[5, 11], [5, 12]], side: 0.5, free: () => false }), null);
  // A corner that is left out makes the house smaller, never larger.
  const rand = randomizer(3);
  const some = Array.from({ length: 40 }, () => shaped({ ...room, wide: 9, deep: 9 }, rand)).filter((p) => p.length > 4);
  assert.ok(some.length > 4 && some.length < 25);
  for (const p of some) assert.ok(Math.abs(areaOf(p)) < Math.abs(areaOf(room.p)));
});
