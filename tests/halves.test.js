// A block for which zoneAt() tells two zones is divided where they meet, and an estate that is mostly lawn is sent back.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf, lawnsOf } from "#maker/faults.mjs";
import { areaOf, cut, inside, lengthOf, meet, rectangle, toLine } from "#maker/geometry.mjs";
import { bordersOf, halvesOf } from "#maker/halves.mjs";
import { complete, layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const ring = rectangle(0, 0, 160, 100),
  STEP = 4,
  zonesOf = (zoneAt) => (part) => {
    const found = new Map(),
      inside = (q) => part.reduce((odd, [x, z], i) => { const [u, v] = part.at(i - 1); return (z > q[1]) !== (v > q[1]) && q[0] < ((u - x) * (q[1] - z)) / (v - z) + x ? !odd : odd; }, false);
    for (let x = -79; x < 80; x += STEP) for (let z = -49; z < 50; z += STEP) if (inside([x, z])) found.set(zoneAt([x, z]), [...(found.get(zoneAt([x, z])) ?? []), [x, z]]);
    return [...found].sort((a, b) => b[1].length - a[1].length);
  },
  halves = (zoneAt) => halvesOf(ring, { zoneAt, zonesOf: zonesOf(zoneAt) }),
  /** The share of the places in each part that have the zone of most of them. */
  pure = (parts, zoneAt) => parts.map((part) => { const zones = zonesOf(zoneAt)(part); return zones[0][1].length / zones.reduce((sum, [, list]) => sum + list.length, 0); });

test("a block with two zones is divided along their border, straight or bent", () => {
  for (const zoneAt of [([x]) => (x < -20 ? "old" : "yard"), ([x, z]) => (z > x * 0.4 ? "old" : "yard"), ([x, z]) => (z > 12 * Math.sin(x / 25) ? "old" : "farm")]) {
    const parts = halves(zoneAt);
    assert.equal(parts.length, 2);
    assert.ok(Math.abs(parts.reduce((sum, part) => sum + Math.abs(areaOf(part)), 0) - 16000) < 1);
    for (const share of pure(parts, zoneAt)) assert.ok(share > 0.93, `${share}`);
  }
});

test("a zone in the middle of a block gets a line on each side of it", () => {
  for (const wide of [16, 24, 36]) {
    const zoneAt = ([x]) => (Math.abs(x - 8) < wide ? "station" : "yard"),
      parts = halves(zoneAt);
    assert.equal(parts.length, 3, `${wide}`);
    for (const share of pure(parts, zoneAt)) assert.ok(share > 0.9, `${share}`);
  }
  // As a model told it: three zones side by side.
  assert.equal(halves(([x]) => (x < -45 ? "centre" : x > -20 && x < 40 ? "estate" : "villa")).length, 4);
});

test("a lane runs along the border of two parts, but not through what is in its way", () => {
  const parts = halves(([x]) => (x < 10 ? "old" : "wood")),
    [whole, ...none] = bordersOf(parts);
  assert.equal(none.length, 0);
  assert.deepEqual(whole.parts, parts);
  // From one side of the block to the other, with every point of it on both parts.
  assert.ok(lengthOf(whole.p) > 99 && [whole.p[0], whole.p.at(-1)].every(([, z]) => Math.abs(Math.abs(z) - 50) < 0.01));
  for (const q of whole.p) for (const part of parts) assert.ok(toLine(part, q, true).d < 0.05, `${q}`);
  assert.deepEqual(bordersOf([ring]), []);
  // A temple at the foot of the hill divides it, and the lane ends before and behind.
  const keep = rectangle(10, 0, 24, 20),
    around = bordersOf(parts, { keeps: [keep] });
  assert.equal(around.length, 2);
  for (const { p } of around) {
    assert.ok(lengthOf(p) > 30);
    for (const q of p) assert.ok(!inside(keep, q) && toLine(keep, q, true).d > 4, `${q}`);
  }
  assert.equal(bordersOf(parts, { unfit: () => true }).length, 0);
  assert.equal(bordersOf(parts, { unfit: (line) => line.some(([, z]) => z > 0) }).length, 1, "only as far as it is not too steep");
});

test("the alleys of a quarter end on a lane at the foot of the hill and beside the fields", () => {
  for (const other of ["wood", "farm"]) {
    const town = layOut(plain({ zoneAt: ([, z]) => (z < -40 ? other : "old"), streets: [[[-150, 60], [150, 60]], [[-100, -150], [-100, 150]], [[100, -150], [100, 150]]].map((p) => ({ kind: "tertiary", p })) })),
      streets = town.streets.filter(({ kind, drive }) => kind !== "path" && !drive),
      lane = streets.find(({ kind, p }) => kind === "service" && p.every(([, z]) => Math.abs(z + 40) < 17) && lengthOf(p) > 20);
    assert.ok(lane, other);
    for (const { p } of streets) for (const q of [p[0], p.at(-1)])
      if (Math.max(...q.map(Math.abs)) < 148) assert.ok(streets.some((o) => o.p !== p && toLine(o.p, q).d < 0.3), `${other}: an end at ${q.map(Math.round)}`);
  }
});

test("a small corner of another zone divides nothing", () => {
  assert.deepEqual(halves(() => "old"), [ring]);
  assert.deepEqual(halves(([x, z]) => (x < -60 && z < -20 ? "old" : "yard")), [ring]);
});

test("no part crosses itself or leaves its block, wherever the zones meet", () => {
  const crosses = (p) => p.some((a, i) => p.some((c, k) => k > i + 1 && (i || k < p.length - 1) && meet(a, p[i + 1], c, p[(k + 1) % p.length])));
  let divided = 0;
  for (let x = -60; x <= 60; x += 24) for (let z = -35; z <= 35; z += 14) for (const way of [1, -1]) {
    const parts = halves(([u, v]) => (way * (u - x) > 0 && v > z ? "villa" : "old"));
    divided += parts.length > 1;
    for (const part of parts) assert.ok(!crosses(part) && part.every(([u, v]) => Math.abs(u) < 80.01 && Math.abs(v) < 50.01), `${x}, ${z}`);
  }
  assert.ok(divided > 20, `${divided}`);
});

test("a street that leads through a block to other ground within it gives no ground to both parts of it", () => {
  // The street is two sides of the block at the same place. The line may meet it, or pass beyond its end.
  const around = [[0, 0], [160, 0], [160, 45], [100, 45], [100, 30], [60, 30], [60, 70], [100, 70], [100, 45], [160, 45], [160, 100], [0, 100]],
    spur = [[0, 0], [70, 0], [70, 60], [70, 0], [160, 0], [160, 100], [0, 100]],
    neck = [[0, 0], [70, 0], [70, 40], [90, 40], [90, 0], [160, 0], [160, 100], [90, 100], [90, 40], [70, 40], [70, 100], [0, 100]],
    whole = (outline) => Math.abs(areaOf(outline));
  let met = 0;
  for (const told of [around, spur, neck, ring]) for (const outline of [told, [...told].reverse()]) for (let degrees = 0; degrees < 360; degrees += 15) for (const z of [-30, 10, 30, 50, 80]) {
    const a = (degrees * Math.PI) / 180,
      made = cut(outline, [130, z], [Math.cos(a), Math.sin(a)]);
    if (!made) continue;
    met++;
    const sum = made.rings.reduce((all, part) => all + whole(part), 0);
    assert.ok(Math.abs(sum - whole(outline)) < 1, `${sum} of ${whole(outline)} at ${degrees}, ${z}`);
  }
  assert.ok(met > 400, `${met}`);
});

test("a town whose zones meet between two streets has no block of mixed use", () => {
  const plan = plain({ zoneAt: ([x, z]) => (x < -75 ? "yard" : z < 0 ? "old" : "villa") }),
    laid = layOut(plan);
  assert.deepEqual(faultsOf(complete(plan), laid).filter((text) => /zone/.test(text)), []);
  assert.ok(laid.buildings.filter(({ zone, p }) => zone === "yard" && p[0][0] < -75).length > 3);
});

test("an estate needs homes on most of its ground", () => {
  const block = (x, z) => ({ p: rectangle(x, z, 50, 12), h: 45, type: 1 }),
    estate = [{ zone: "estate", place: [0, 0], ring: rectangle(0, 0, 200, 200) }],
    lawns = (buildings, more = {}) => lawnsOf(complete(plain({ sites: [{ keep: rectangle(0, 0, 200, 200), buildings }], ...more })), estate);
  const [lawn] = lawns([block(-60, -80), block(10, -80)]);
  assert.ok(lawn.metres > 15000 && lawn.more >= 5 && lawn.place[1] > -50, JSON.stringify(lawn));
  assert.deepEqual(lawns([-70, 0, 70].flatMap((x) => [-80, -30, 20, 70].map((z) => block(x, z)))), []);
});

test("a lane between two quarters ends at a street or another lane, and never crosses a stream", () => {
  const stream = [[-60, 250], [-70, 72], [-60, 10]],
    { streets } = layOut(complete(plain({
      size: 500, zoneAt: ([, z]) => (z > 70 ? "farm" : "villa"), streams: [{ kind: "stream", p: stream }],
      streets: [{ kind: "secondary", p: [[-250, 0], [250, 0]] }, { kind: "minor", p: [[0, -250], [0, 250]] }],
    }))),
    along = streets.filter(({ lane, p }) => lane && p.every(([, z]) => Math.abs(z - 70) < 6));
  assert.ok(along.length > 2, `${along.length}`);
  for (const { p } of along) {
    assert.ok(!p.some((b, i) => i && stream.some((d, k) => k && meet(p[i - 1], b, stream[k - 1], d))), JSON.stringify(p));
    for (const q of [p[0], p.at(-1)]) assert.ok(Math.abs(q[0]) > 248 || streets.some((o) => o.p !== p && toLine(o.p, q).d < 0.3), `${q}`);
  }
});

test("the foot of a wood bends towards the town, and never into the hill", () => {
  const cutAt = (zoneAt) => halves(zoneAt).find((part) => part.some(([, z]) => z < -40)),
    line = cutAt(([, z]) => (z > 0 ? "villa" : "wood")).filter(([x, z]) => Math.abs(x) < 60 && Math.abs(z) < 30).map(([, z]) => z);
  assert.ok(Math.max(...line) - Math.min(...line) > 4 && Math.min(...line) > -1.5, `${line.map(Math.round)}`);
  const fields = cutAt(([, z]) => (z > 0 ? "villa" : "farm")).filter(([x, z]) => Math.abs(x) < 60 && Math.abs(z) < 30).map(([, z]) => z);
  assert.ok(Math.max(...fields) - Math.min(...fields) < 1, `${fields.map(Math.round)}`);
});
