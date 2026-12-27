// Finds car parks between the service lanes of small maps and of the example town.
import test from "node:test";
import assert from "node:assert/strict";
import { gap, inside, meets } from "#engine/block-paving.js";
import { BARE, groundOf } from "#engine/yard-cover.js";
import { createKeepOff } from "#engine/car-park-rules.js";
import { paintAisleParks, parksIn, parkTones, planAisleParks } from "#engine/aisle-parks.js";

globalThis.window ??= { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };

const unit = 150;
const m = (...points) => points.map(([x, z]) => [x / unit, z / unit]);
const box = (x0, z0, x1, z1) => m([x0, z0], [x1, z0], [x1, z1], [x0, z1]);
const lane = (...points) => ({ kind: "service", w: 4, p: m(...points) });
const aisle = (z, x0 = 0, x1 = 60) => lane([x0, z], [x1, z]);
const small = (roads, { areas = [], buildings = [], ...rest } = {}) =>
  planAisleParks({ roads, areas, buildings, streams: [], ...rest }, unit);
const bays = (parks) => 2 * parks.reduce((n, o) => n + o.marks.reduce((k, row) => k + row.length - 1, 0), 0);
const comb = [aisle(0), aisle(16), aisle(32)];

test("three aisles side by side are a car park, and two that are joined at both ends", () => {
  // Two strips between them, and a row outside of the first and the last one: six rows.
  const full = bays(small(comb));
  assert.equal(full, 6 * 2 * Math.floor((60 - 7) / 5));
  const pair = [aisle(0), aisle(16)],
    [left, right] = [lane([0, 0], [0, 16]), lane([60, 0], [60, 16])];
  assert.equal(bays(small(pair)), 0, "two lanes may go around a row of houses");
  assert.equal(bays(small([...pair, left])), 0);
  assert.ok(bays(small([...pair, left, right])) > 0);
});

test("two lanes are not three when the map cuts one of them", () => {
  assert.equal(bays(small([aisle(0), aisle(16, 0, 29), aisle(16, 31, 60)])), 0);
  assert.equal(bays(small([aisle(0, 0, 29), aisle(0, 31, 60), aisle(16)])), 0);
  // The third one on the other side makes a car park of all of them.
  assert.ok(bays(small([aisle(0), aisle(16, 0, 29), aisle(16, 31, 60), aisle(32)])) > 0);
});

test("only lanes as far apart as bays need count, and only service lanes on the ground", () => {
  const spread = (d) => bays(small([aisle(0), aisle(d), aisle(2 * d)]));
  for (const d of [8, 12, 24, 40]) assert.equal(spread(d), 0, `${d} m`);
  for (const d of [14, 16, 18, 21]) assert.ok(spread(d) > 0, `${d} m`);
  for (const change of [{ kind: "minor" }, { bridge: true }, { estimated: true }])
    assert.equal(bays(small(comb.map((o) => ({ ...o, ...change })))), 0, JSON.stringify(change));
  assert.equal(bays(small([aisle(0), aisle(16, 45, 105), aisle(32, 90, 150)])), 0, "they hardly meet");
  const askew = [aisle(0), lane([0, 14], [60, 20]), aisle(34)];
  assert.equal(bays(small(askew)), 0);
});

test("wide strips have a planted island in the middle", () => {
  const islands = (d) => small([aisle(0), aisle(d), aisle(2 * d)]).flatMap((o) => o.islands);
  assert.equal(islands(15.2).length, 0);
  const found = islands(18);
  assert.equal(found.length, 2);
  for (const ring of found) for (const [, z] of ring) assert.ok(Math.min(Math.abs(z * unit - 9), Math.abs(z * unit - 27)) < 1.2);
});

test("nothing is planted on a footpath between the cars", () => {
  const wide = [aisle(0), aisle(19), aisle(38)],
    path = { kind: "path", w: 2, p: m([20, 9.5], [36, 9.5]) };
  const [free, walked] = [[], [path]].map((more) => small([...wide, ...more]));
  const area = (parks) => parks.flatMap((o) => o.islands).reduce((sum, ring) =>
    sum + Math.abs(ring.reduce((n, [x, z], i) => n + x * ring[(i + 1) % 4][1] - ring[(i + 1) % 4][0] * z, 0)) / 2, 0) * unit * unit;
  assert.ok(area(walked) > 0 && area(walked) < area(free));
  for (const ring of walked.flatMap((o) => o.islands))
    for (let i = 0; i < 4; i++) assert.ok(gap(ring[i], ring[(i + 1) % 4], ...path.p) * unit > 0.99);
  assert.equal(bays(walked), bays(free), "the cars stay");
});

test("no corner of a bay lies on a lawn", () => {
  // The lawn covers less than half of the bays, not their middle.
  const lawn = [{ kind: "grass", rings: [box(-50, 6, 150, 10)] }];
  const ground = small(comb, { areas: lawn }).flatMap((o) => o.marks.flat(2));
  for (const [, z] of ground) assert.ok(z * unit <= 6.6 || z * unit >= 9.4, `${z * unit}`);
});

test("bays give way to all that is mapped", () => {
  const free = bays(small(comb)),
    house = { p: box(20, 4, 34, 12), type: 2, h: 8 };
  for (const [name, options] of Object.entries({
    house: { buildings: [house] },
    pitch: { areas: [{ kind: "pitch", rings: [box(20, 4, 34, 12)] }] },
    stream: { streams: [{ w: 3, p: m([27, -30], [27, 60]) }] },
  })) {
    const parks = small(comb, options);
    assert.ok(bays(parks) > 0 && bays(parks) < free, `${name}: ${bays(parks)} of ${free}`);
    for (const ring of parks.flatMap((o) => o.marks.flat()))
      assert.ok(!ring.some((q) => inside([box(20, 4, 34, 12)], q)) || name === "stream", name);
  }
  const all = [{ kind: "grass", rings: [box(-50, -50, 150, 150)] }];
  assert.equal(bays(small(comb, { areas: all })), 0, "in a park");
  // What lies on top of the grass counts, and not the grass.
  assert.equal(bays(small(comb, { areas: [...all, { kind: "commercial", rings: all[0].rings }] })), free);
  // A row outside of the lanes stays on the same land as the car park.
  const land = [{ kind: "commercial", rings: [box(-50, -2, 150, 34)] }];
  assert.equal(bays(small(comb, { areas: land })), (free * 4) / 6);
  assert.equal(planAisleParks({ roads: comb, areas: [], buildings: [] }, unit, () => true).length, 0, "kept off");
});

test("homes whose cars are all below them have no car park beside them", () => {
  const home = (parking) => [{ p: box(0, 45, 60, 58), type: 1, h: 60, parking }];
  assert.ok(bays(small(comb, { buildings: home(2) })) > 0);
  assert.equal(bays(small(comb, { buildings: home(1) })), 0);
  assert.equal(bays(small(comb, { buildings: home(0) })), 0, "without a record");
});

const { loadRegion } = await import("#engine/region.js"),
  map = loadRegion();
test("bays of different rows never overlap", () => {
  const rows = map.parks.flatMap((o) => o.marks.map((row) => [row[0][0], row.at(-1)[0], row.at(-1)[1], row[0][1]])),
    boxes = rows.map((p) => [0, 1].flatMap((k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))]));
  const clash = [];
  assert.ok(rows.length > 4, `${rows.length} rows`);
  rows.forEach((p, i) => {
    for (let j = i + 1; j < rows.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      if (a[0] > b[1] || a[1] < b[0] || a[2] > b[3] || a[3] < b[2]) continue;
      const slim = (q) => { // without the lines that neighbours share
        const mid = [0, 1].map((k) => q.reduce((n, o) => n + o[k], 0) / 4);
        return q.map((o) => o.map((v, k) => mid[k] + (v - mid[k]) * 0.9));
      };
      if (meets(slim(p), slim(rows[j]), 0)) clash.push(p[0].map((v) => v.toFixed(2)).join());
    }
  });
  assert.deepEqual(clash, []);
});

test("invented car parks keep off those that the map tells of", () => {
  const [park] = small(comb),
    outline = park.ground[0],
    base = { roads: comb, streams: [], buildings: [] };
  const middle = [0, 1].map((k) => outline.reduce((n, q) => n + q[k], 0) / 4),
    spot = outline.map((q) => q.map((v, k) => middle[k] + (v - middle[k]) * 0.1));
  const way = { way: -9 };
  assert.equal(createKeepOff(base, unit)(spot, way), false);
  assert.equal(createKeepOff({ ...base, parks: [park] }, unit)(spot, way), true);
  // Asking again for the same map gives what was made for it, but never for another one.
  assert.equal(createKeepOff(base, unit), createKeepOff(base, unit));
  const walls = [{ p: outline }];
  assert.equal(createKeepOff({ ...base, buildings: walls }, unit)(spot, way), true);
});

test("all of it is painted close up, and little of it from afar or for planting", () => {
  const parks = small([aisle(0), aisle(18), aisle(36)]),
    rect = [-1, -1, 3, 3];
  const draw = (options) => {
    const drawn = [];
    let depth = 0;
    const ctx = {
      save: () => depth++, restore: () => depth--, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
      fill: () => drawn.push(ctx.fillStyle), stroke: () => drawn.push(ctx.strokeStyle),
    };
    paintAisleParks(ctx, parks, { rect, unit, detailed: true, ...options });
    assert.equal(depth, 0);
    return drawn;
  };
  assert.deepEqual(new Set(draw()), new Set(Object.values(parkTones)));
  assert.deepEqual(draw({ detailed: false }), [parkTones.asphalt]);
  assert.deepEqual(draw({ detailed: false, bare: BARE }), [BARE]);
  assert.deepEqual(draw({ rect: [9, 9, 3, 3] }), []);
  assert.equal(parksIn(parks, rect).length, parks.length);
  for (const [name, tone] of Object.entries(parkTones)) {
    const rgb = [1, 3, 5].map((i) => parseInt(tone.slice(i, i + 2), 16)),
      [r, , b] = rgb.map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);
    assert.ok(b - r < 0.05, `${name} looks like water`);
    if (name === "asphalt") assert.equal(groundOf(...rgb, 255), 0, "nothing grows there");
  }
});
