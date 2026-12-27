// Golf courses, driving ranges, rows of trees, power lines and tall things, on made-up places.
import test from "node:test";
import assert from "node:assert/strict";
import { inside } from "#engine/block-paving.js";
import { addBar, addTurned } from "#engine/bars.js";
import { addRange, inRange, isRange, planRanges, rangeNets } from "#engine/driving-range.js";
import { golfers, planGolf } from "#engine/golf.js";
import { offLanes, pointsOf, readOutdoors, treesOf } from "#engine/outdoors.js";
import { addPylon, planWires, wireLines, wireShade } from "#engine/power-lines.js";
import { sizeOf } from "#engine/plan-geometry.js";
import { planTall } from "#engine/tall-things.js";

const UNIT = 150,
  m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const bound = (item, points, margin = 0.2) => {
  const [xs, zs] = [0, 1].map((k) => points.map((q) => q[k]));
  return Object.assign(item, { box: [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin] });
};
const shape = (points, more = {}) => bound({ ...more, p: m(points) }, m(points));
const kit = { ground: () => 1, unit: UNIT, vertical: 1.65 / UNIT };
/** A Prisms that keeps what it is given. */
const batch = () => ({
  points: [], normals: [], index: [], blocks: [],
  push(x, y, z, a, b, c) {
    this.normals.push([a, b, c]);
    return this.points.push([x, y, z]) - 1;
  },
  add(p, foot, top) {
    this.blocks.push({ p, foot, top });
  },
});
const near = (a, b, metres = 1) => Math.hypot(a[0] - b[0], a[1] - b[1]) * UNIT < metres;

test("lines are told as steps", () => {
  assert.deepEqual(pointsOf([1000, 2000, 500, 0, 0, -1000]), [[1, 2], [1.5, 2], [1.5, 1]]);
  const facts = { golf: [["g", [0, 0, 100, 0, 0, 100]]], ranges: [], rows: [[0, 0, 100, 0]], trees: [[3, 4]], wires: [[154, 2, [0, 0, 2000, 0], "tt"]], tall: [["mast", 1, 2, 0, 0]], piers: [[2.5, [0, 0, 1000, 0]]], exits: [[1, 2, "3"]] };
  const read = readOutdoors(facts, bound);
  assert.equal(read.golf[0].part, "green");
  assert.deepEqual(read.golf[0].box.map((n) => Math.round(n * 100) / 100), [0, 0.1, 0, 0.1]);
  assert.deepEqual([read.wires[0].kv, read.wires[0].posts, read.piers[0].wide, read.tall[0].kind], [154, "tt", 2.5, "mast"]);
});

test("a row of trees goes on around its bends in even steps", () => {
  const list = treesOf({ rows: [{ p: m([[0, 0], [20, 0], [20, 25]]) }], trees: [[5, 5]] }, UNIT);
  assert.equal(list.length, 1 + 6);
  const row = list.slice(1).map(([x, z]) => Math.round((x + z) * UNIT * 10) / 10);
  assert.deepEqual(row, [0, 7.5, 15, 22.5, 30, 37.5]);
  assert.equal(new Set(list.slice(1).map((q) => q[2])).size, 1, "all of one row know it");
});

test("mapped trees keep off the lanes, on their own side", () => {
  const street = shape([[0, 0], [100, 0]], { w: 8, kind: "tertiary" }),
    other = shape([[50, -40], [50, 40]], { w: 6, kind: "residential" }),
    path = shape([[0, 20], [100, 20]], { w: 3, kind: "path" }),
    bridge = shape([[0, 30], [100, 30]], { w: 20, kind: "primary", bridge: true });
  const stand = (x, z, roads = [street, other, path, bridge]) =>
    offLanes([[x / UNIT, z / UNIT, 7]], () => roads, UNIT).map(([a, b, row]) => [a * UNIT, b * UNIT, row].map((n) => Math.round(n * 10) / 10));
  assert.deepEqual(stand(20, 3), [[20, 4.7, 7]]);
  assert.deepEqual(stand(20, -1), [[20, -4.7, 7]]);
  for (const q of [[20, 5], [20, 20], [20, 30]]) assert.deepEqual(stand(...q), [[...q, 7]], "nothing in the way");
  // In the middle of a crossing it goes to one of the corners, and has none within a dense net.
  const [[x, z]] = stand(49, 1);
  assert.ok(Math.abs(x - 50) > 3.6 && Math.abs(z) > 4.6, `${x}, ${z}`);
  assert.deepEqual(stand(20, 0, Array.from({ length: 9 }, (_, i) => shape([[0, i * 8 - 32], [100, i * 8 - 32]], { w: 8, kind: "service" }))), []);
});

// A fairway from west to east that widens towards the east.
const fairway = [[0, -14], [150, -18], [300, -26], [320, 0], [300, 26], [150, 18], [0, 14], [-8, 0]];
const course = (more = [], free) => planGolf([shape(fairway, { part: "fairway" }), ...more], UNIT, bound, free);
const parts = ({ list }, part) => list.filter((o) => o.part === part);

test("a fairway without a green gets one at its wider end, and tees at the other", () => {
  const plan = course();
  const [green, ...others] = parts(plan, "green");
  assert.equal(others.length, 0);
  assert.ok(green.guess);
  const c = [0, 1].map((k) => (green.p.reduce((sum, q) => sum + q[k], 0) / green.p.length) * UNIT);
  assert.ok(c[0] > 290 && c[0] < 312 && Math.abs(c[1]) < 4, `${c}`);
  assert.equal(parts(plan, "tee").length, 2);
  for (const { p } of parts(plan, "tee")) for (const [x] of p) assert.ok(x * UNIT < 40);
  assert.ok(parts(plan, "bunker").length > 0);
  // All of it on the fairway, and nothing on the green.
  for (const { p } of [...parts(plan, "bunker"), ...parts(plan, "tee")])
    for (const q of p) assert.ok(inside([m(fairway)], q) && !inside([green.p], q));
});

test("a mapped green stays the only one", () => {
  const own = shape([[320, -10], [345, -10], [345, 12], [320, 12]], { part: "green" });
  const plan = course([own]);
  assert.equal(parts(plan, "green").length, 1);
  assert.equal(parts(plan, "bunker").length + parts(plan, "tee").length, 0);
  assert.equal(plan.list.length, 2);
});

test("the cart path keeps outside of the fairway, on the side with room", () => {
  for (const [free, side] of [[(x, z) => z > 0, 1], [(x, z) => z < 0, -1]]) {
    const { paths } = course([], (x, z) => Math.abs(z * UNIT) < 4 || free(x, z));
    assert.equal(paths.length, 1);
    const middle = paths[0].p.filter(([x]) => x * UNIT > 60 && x * UNIT < 250);
    assert.ok(middle.length > 2);
    for (const q of middle) assert.ok(q[1] * side > 0 && !inside([m(fairway)], q), `${q.map((n) => n * UNIT)}`);
  }
  assert.equal(course([], () => false).paths.length, 0);
});

test("players stand on the green and look at its middle", () => {
  const list = Array.from({ length: 60 }, (_, i) => {
    const at = i * 60;
    return shape([[at, 0], [at + 24, 0], [at + 24, 24], [at, 24]], { part: "green" });
  });
  const { people, carts } = golfers(list, [0, 0, 30, 1], kit);
  assert.ok(carts.length > 10 && carts.length < 32, `${carts.length}`);
  assert.equal(people.length, 4 * carts.length);
  for (const { x, z, y, ux, uz } of people) {
    const { p } = list[Math.floor((x * UNIT) / 60)];
    assert.ok(inside([p], [x, z]) && y === 1);
    const c = [p[0][0] + 12 / UNIT, 12 / UNIT];
    assert.ok((c[0] - x) * ux + (c[1] - z) * uz > 0);
  }
  // No cart waits in a pond or a bunker, not even where there is no other place.
  const pond = (x, z) => z * UNIT > 26,
    sand = list.map((o) => shape([[-30, -40], [54, -40], [54, -2], [-30, -2]].map(([x, z]) => [x + o.p[0][0] * UNIT, z]), { part: "bunker" })),
    dry = golfers([...list, ...sand], [0, 0, 30, 1], { ...kit, wet: pond });
  assert.equal(dry.people.length, people.length);
  for (const { x, z } of dry.carts) assert.ok(!pond(x, z) && !sand.some(({ p }) => inside([p], [x, z])));
  assert.ok(golfers(list, [0, 0, 30, 1], { ...kit, wet: pond }).carts.length === carts.length, "there is another side");
  assert.equal(golfers(list, [0, 0, 30, 1], { ...kit, wet: () => true }).carts.length, 0);
});

// A field of 120 by 50 metres with its house at the west.
const field = [[0, 0], [120, 0], [120, 50], [0, 50]];
const house = shape([[-9, 0], [-1, 0], [-1, 50], [-9, 50]]);

test("nets stand on all sides of a range but that of its house", () => {
  const [range] = planRanges([shape(field)], [house], UNIT);
  assert.ok(near(range.front.m, m([[0, 25]])[0], 6));
  assert.equal(range.house, false);
  assert.deepEqual(range.nets.map(({ l }) => Math.round(l)).sort((a, b) => a - b), [50, 120, 120]);
  assert.ok(range.u[0] > 0.99 && Math.abs(range.long - 120) < 1);
  const { geometry } = rangeNets([range], kit),
    { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) assert.ok(position.getX(i) * UNIT > -0.1);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  assert.ok(Math.abs((max.y - min.y) / kit.vertical - range.tall) < 0.01 && range.tall > 20);
});

test("on a slope no net is much higher than the others, and its beams are above the ground", () => {
  // 30 m up from west to east, twice as steep as any real one.
  const hill = { ...kit, ground: (x) => 5 + x * UNIT * 0.25 * kit.vertical },
    [range] = planRanges([shape(field)], [house], UNIT),
    { position } = rangeNets([range], hill).geometry.attributes;
  const high = (x, y) => (y - hill.ground(x)) / hill.vertical;
  for (let i = 0; i < position.count; i += 2) {
    const own = high(position.getX(i + 1), position.getY(i + 1));
    assert.ok(own > 0.59 * range.tall && own < 1.41 * range.tall, `${own} m instead of ${range.tall}`);
  }
  const frame = batch();
  addRange(frame, range, hill);
  // The feet are just below the ground, the tops and both beams well above it.
  const heights = frame.points.map(([x, y]) => high(x, y)).sort((a, b) => a - b);
  assert.ok(heights[0] > -2.5);
  const beams = heights.filter((h) => h > 1);
  assert.ok(beams[0] > 0.52 * 0.55 * range.tall, `${beams[0]}`);
  assert.ok(beams.some((h) => h < 0.6 * range.tall), "the lower beam");
});

test("a net leaves the way free where a street runs through the field", () => {
  const street = shape([[60, -50], [60, 100]], { w: 6, kind: "service" }),
    under = shape([[30, -50], [30, 100]], { w: 6, kind: "service", sunk: true }),
    [range] = planRanges([shape(field)], [house], UNIT, [street, under]),
    { geometry } = rangeNets([range], kit),
    { position } = geometry.attributes;
  const pieces = [];
  for (let i = 0; i < geometry.index.count; i += 6)
    pieces.push([geometry.index.getX(i), geometry.index.getX(i + 2)].map((k) => [position.getX(k) * UNIT, position.getZ(k) * UNIT]));
  const across = (x) => pieces.filter(([[a, c], [b]]) => Math.min(a, b) < x && Math.max(a, b) > x && (c < 1 || c > 49)).length;
  assert.equal(across(60), 0);
  assert.equal(across(30), 2, "nor does a tunnel matter");
  // Neither poles nor beams stand on a wide one.
  const [wide] = planRanges([shape(field)], [house], UNIT, [shape([[60, -50], [60, 100]], { w: 24, kind: "primary" })]),
    frame = batch();
  addRange(frame, wide, kit);
  for (const [x] of frame.points) assert.ok(Math.abs(x * UNIT - 60) > 12, "a pole on the street");
});

test("nets stand beside a street that the outline reaches into", () => {
  const along = shape([[-20, 49], [140, 51]], { w: 4, kind: "service" }),
    [range] = planRanges([shape(field)], [house], UNIT, [along]),
    [plain] = planRanges([shape(field)], [house], UNIT);
  const zs = ({ nets }) => nets.flatMap(({ a, b }) => [a[1], b[1]]).map((z) => z * UNIT);
  assert.ok(Math.max(...zs(range)) < 46.6 && Math.max(...zs(range)) > 43, `${Math.max(...zs(range))}`);
  assert.ok(Math.min(...zs(range)) === 0 && range.nets.length === 3);
  assert.ok(range.nets.every(({ open }) => open.every((n) => !n)), "all of them closed");
  assert.equal(Math.max(...zs(plain)), 50);
});

test("without a house on the map one stands at the wider end", () => {
  const [range] = planRanges([shape([[0, 10], [120, 0], [120, 50], [0, 40]])], [], UNIT);
  assert.ok(range.house && range.front.m[0] * UNIT > 119);
  assert.ok(range.nets.length === 3 && !range.nets.includes(range.front));
  // It has windows and a way in at its back, as that is what a street sees of it.
  const boxes = [];
  addRange({ add: (p, foot, top, high, wall) => boxes.push({ p, wall: wall.getHexString() }), push: () => 0, index: [] }, range, { ground: () => 0, unit: UNIT, vertical: 1.65 / UNIT });
  const tones = Map.groupBy(boxes, ({ wall }) => wall);
  assert.ok([...tones.values()].some((list) => list.length >= 6 && list.length % 2 === 0), "a row of panes on each floor");
  for (const { p } of boxes) for (const [x] of p) assert.ok(x * UNIT < 122.5, `${x * UNIT}`);
});

test("what is built over or too short is no range", () => {
  assert.equal(planRanges([shape(field)], [shape([[10, 5], [100, 5], [100, 45], [10, 45]])], UNIT).length, 0);
  assert.equal(planRanges([shape([[0, 0], [30, 0], [30, 25], [0, 25]])], [], UNIT).length, 0);
});

test("a range that is mapped as a building is found, its house is not", () => {
  assert.ok(isRange(shape([[1, 1], [119, 0], [120, 49], [0, 50]]), [shape(field)], UNIT));
  assert.ok(!isRange(house, [shape(field)], UNIT));
  // The box of a building has a margin of 30 m and that of a range has none.
  const [bare, wide] = [bound({ p: m(field) }, m(field), 0), bound({ p: m(field) }, m(field), 0.2)];
  assert.ok(isRange(wide, [bare], UNIT) && isRange(bare, [wide], UNIT));
  assert.ok(!isRange(shape([[0, 0], [60, 0], [60, 50], [0, 50]]), [bare], UNIT));
  assert.ok(!isRange(shape([[20, 0], [140, 0], [140, 50], [20, 50]]), [bare], UNIT));
  assert.ok(!isRange(shape([[20, -12.5], [100, -12.5], [100, 62.5], [20, 62.5]]), [bare], UNIT));
  const ranges = planRanges([shape(field)], [], UNIT);
  assert.ok(inRange(ranges, ...m([[60, 25]])[0], 0.01, UNIT));
  assert.ok(inRange(ranges, ...m([[123, 25]])[0], 4 / UNIT, UNIT));
  assert.ok(!inRange(ranges, ...m([[123, 25]])[0], 2 / UNIT, UNIT));
});

test("pylons stand at the points of a line and look along it", () => {
  const line = shape([[0, 0], [300, 0], [450, 1], [600, 0], [600, 300]], { kv: 154, circuits: 2, posts: "tt-t-" });
  const { pylons, spans } = planWires([line], UNIT);
  // The point without a pylon on the straight is left out, the last one ends at a portal.
  assert.deepEqual(pylons.map(({ x, z }) => [x, z].map((n) => Math.round(n * UNIT))), [[0, 0], [300, 0], [600, 0], [600, 300]]);
  assert.deepEqual(pylons.map(({ portal }) => portal), [false, false, false, true]);
  assert.ok(Math.abs(pylons[1].u) > 0.99);
  assert.ok(Math.abs(Math.abs(pylons[2].u) - Math.SQRT1_2) < 0.01, "halfway around a bend");
  assert.equal(spans.length, 3);
  // Two lines that share a pylon have one there, the larger one.
  const both = planWires([line, shape([[300, 0], [300, -400]], { kv: 345, circuits: 2, posts: "tt" })], UNIT);
  assert.equal(both.pylons.length, 5);
  assert.equal(both.pylons.find(({ x, z }) => near([x, z], [2, 0])).kv, 345);
});

test("wires hang from the arms, sag between them and end at the border of the map", () => {
  const { spans, pylons } = planWires([shape([[0, 0], [300, 0]], { kv: 154, circuits: 2, posts: "tt" })], UNIT);
  const lines = wireLines(spans, { ...kit, bounds: [-1, 1, -1, 1] }),
    { position } = lines.geometry.attributes;
  let [low, high, east] = [Infinity, 0, 0];
  for (let i = 0; i < position.count; i++) {
    const h = (position.getY(i) - 1) / kit.vertical;
    low = Math.min(low, h);
    high = Math.max(high, h);
    east = Math.max(east, position.getX(i));
    assert.ok(Math.abs(position.getZ(i) * UNIT) < 6);
  }
  assert.ok(Math.abs(high - pylons[0].high) < 0.01, "the uppermost is on its top");
  // The lowest arm is at 24 m, and a span of 300 m sags by 10 m, of which half is within the map.
  assert.ok(low > 13 && low < 16, `${low}`);
  assert.ok(Math.abs(east - 1) < 1e-6);
  assert.equal(position.count, 7 * 10 * 2);
  assert.equal(wireLines(spans, { ...kit, bounds: [5, 6, 5, 6] }), null);
  assert.ok(wireShade(3) > 0.5 && wireShade(30) === 0);
});

test("a long span is drawn tighter instead of touching the ground", () => {
  const low = (length, ground) => {
    const { spans } = planWires([shape([[0, 0], [length, 0]], { kv: 154, circuits: 2, posts: "tt" })], UNIT),
      { position } = wireLines(spans, { ...kit, ground, bounds: [-1, 9, -1, 1] }).geometry.attributes;
    return Math.min(...Array.from({ length: position.count }, (_, i) => (position.getY(i) - ground(position.getX(i))) / kit.vertical));
  };
  const flat = () => 1;
  assert.ok(low(300, flat) < 15, "as heavy as ever where there is room");
  for (const length of [470, 620, 900]) assert.ok(low(length, flat) > 8.9 && low(length, flat) < 11, `${low(length, flat)}`);
  // A hill of 12 m halfway.
  const hill = (x) => 1 + 12 * kit.vertical * Math.max(0, 1 - Math.abs(x * UNIT - 200) / 60);
  assert.ok(low(400, hill) > 5, `${low(400, hill)}`);
});

test("a pylon stands on the ground on four legs, and its bracing comes with a close-up", () => {
  const [pylon] = planWires([shape([[0, 0], [300, 0]], { kv: 345, circuits: 4, posts: "tt" })], UNIT).pylons;
  const [plain, close] = [batch(), batch()];
  addPylon(plain, pylon, kit);
  addPylon(close, pylon, kit, true);
  const heights = plain.points.map(([, y]) => (y - 1) / kit.vertical);
  assert.ok(Math.min(...heights) < 0 && Math.min(...heights) > -2);
  assert.ok(Math.abs(Math.max(...heights) - pylon.high) < 1);
  assert.ok(plain.index.length / 3 < 520 && close.index.length > plain.index.length);
});

test("bars and poles face outwards", () => {
  const b = batch();
  addBar(b, [0, 0, 0], [1, 2, -1], 0.1, null, { caps: true });
  addBar(b, [0, 0, 0], [0, -1, 0], 0.1, null, { caps: "end", sides: 3 });
  addTurned(b, 1, 2, [[0, 1], [2, 0.5], [2, 0.8], [3, 0]], 8);
  for (let i = 0; i < b.index.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => b.points[b.index[i + k]]),
      [u, v] = [q, r].map((o) => o.map((n, k) => n - p[k])),
      c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      n = b.normals[b.index[i]];
    if (Math.hypot(...c) > 1e-9) assert.ok(c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0, `triangle ${i / 3}`);
  }
  assert.equal(b.index.length / 3, 12 + 7 + 3 * 16);
});

test("silos take the place of their building, chimneys stand for themselves", () => {
  const silo = Object.assign(shape([[0, 0], [20, 0], [20, 20], [0, 20]]), { h: 11 }),
    other = Object.assign(shape([[50, 0], [70, 0], [70, 20], [50, 20]]), { h: 11 });
  const free = planTall([
    { kind: "silo", x: 10 / UNIT, z: 10 / UNIT, wide: 20, high: 0 },
    { kind: "chimney", x: 60 / UNIT, z: 10 / UNIT, wide: 5, high: 0 },
    { kind: "chimney", x: 1, z: 1, wide: 5, high: 90 },
    { kind: "cooling", x: 1, z: 1, wide: 5, high: 0 },
  ], [silo, other], UNIT);
  assert.equal(silo.vessel.kind, "silo");
  assert.equal(silo.h, silo.vessel.high);
  assert.equal(other.vessel, undefined);
  assert.deepEqual(free.map(({ kind, high }) => [kind, high]), [["chimney", 58], ["chimney", 90]]);
  assert.ok(sizeOf(silo.p) > 0);
});
