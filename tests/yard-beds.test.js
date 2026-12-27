// The planting beds that fill the inferred paving between buildings.
import test from "node:test";
import assert from "node:assert/strict";
import { BARE, LAWN, NONE, PAVED } from "#engine/yard-cover.js";
import { cutYards, openness, outlines, paintBeds, planBeds, SLIM, WAY, YARD_DENSITY } from "#engine/yard-beds.js";

const METRES = 150,
  density = YARD_DENSITY;
/** A yard as createYardCover() returns it, with the code that `kind(x, z)` gives in metres. */
function yardOf(rect, kind) {
  const [x0, z0, w, d] = rect,
    wide = Math.round(w * density),
    deep = Math.round(d * density),
    codes = new Uint8Array(wide * deep);
  for (let j = 0; j < deep; j++)
    for (let i = 0; i < wide; i++)
      codes[j * wide + i] = kind((x0 + (i + 0.5) / density) * METRES, (z0 + (j + 0.5) / density) * METRES);
  return { codes, wide, deep, density, rect };
}
const pairs = (ring) => Array.from({ length: ring.length / 2 }, (_, i) => [ring[i * 2] * METRES, ring[i * 2 + 1] * METRES]);
/** Even-odd rule over all rings, in metres. */
function holds(beds, x, z) {
  let odd = false;
  for (const ring of beds) {
    const p = pairs(ring);
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
        odd = !odd;
  }
  return odd;
}

test("openness counts the pixels to the nearest edge of the paving", () => {
  const wide = 21, deep = 15,
    codes = new Uint8Array(wide * deep).fill(PAVED);
  codes[7 * wide + 10] = NONE;
  const far = openness(codes, wide, deep),
    at = (i, j) => far[j * wide + i] / 3;
  assert.equal(at(10, 7), 0);
  assert.equal(at(11, 7), 1);
  assert.equal(at(13, 7), 3);
  assert.equal(at(1, 5), 1, "the border of the grid is an edge, too");
  assert.ok(Math.abs(at(12, 9) - Math.hypot(2, 2)) < 0.2);
  assert.ok(openness(new Uint8Array(wide * deep), wide, deep).every((n) => n === 0));
});

test("outlines are closed, follow the field between the pixels and keep holes", () => {
  const wide = 40, deep = 30,
    field = new Float32Array(wide * deep);
  for (let n = 0; n < field.length; n++) {
    const r = Math.hypot((n % wide) - 19.3, Math.floor(n / wide) - 14.6);
    field[n] = Math.min(11 - r, r - 4); // a ring
  }
  const rings = outlines(field, wide, deep);
  assert.equal(rings.length, 2);
  const radii = rings.map((ring) => {
    const all = Array.from({ length: ring.length / 2 }, (_, i) => Math.hypot(ring[i * 2] - 19.3, ring[i * 2 + 1] - 14.6));
    assert.ok(Math.max(...all) - Math.min(...all) < 0.25, "not round");
    const last = Math.hypot(ring[0] - ring.at(-2), ring[1] - ring.at(-1));
    assert.ok(last <= 1.5, "an open end");
    return all[0];
  }).sort((a, b) => a - b);
  assert.ok(Math.abs(radii[0] - 4) < 0.2 && Math.abs(radii[1] - 11) < 0.2, String(radii));
  // Two corners that touch across a square stay two shapes.
  const corners = new Float32Array(16).fill(-1);
  corners[5] = corners[10] = 1;
  assert.equal(outlines(corners, 4, 4).length, 2);
});

test("beds lie on open paving only and leave a way around it", () => {
  // Paving with a wall along x = 60, and lawn beyond z = 90.
  const kind = (x, z) => (Math.abs(x - 60) < 4 ? NONE : z > 90 ? LAWN : PAVED),
    yard = yardOf([0, 0, 1.2, 1], kind),
    beds = planBeds(yard);
  assert.ok(beds.length > 1, `${beds.length} beds`);
  let points = 0;
  for (const ring of beds)
    for (const [x, z] of pairs(ring)) {
      points++;
      const room = Math.min(Math.abs(x - 60) - 4, 90 - z);
      // The outline runs between the middles of two pixels.
      assert.ok(room > WAY - METRES / density / 4, `${room} m to a wall or lawn at ${x}, ${z}`);
    }
  assert.ok(points > 60);
  // About half of it stays paved, and the plan tells planting where the beds are.
  let green = 0, all = 0;
  for (let x = 2; x < 178; x += 3)
    for (let z = 2; z < 88; z += 3) {
      if (kind(x, z) !== PAVED) continue;
      all++;
      if (holds(beds, x, z)) green++;
    }
  assert.ok(green / all > 0.2 && green / all < 0.65, `${green / all} of the paving is green`);
  assert.ok(yard.codes.some((code, n) => code === LAWN && Math.floor(n / yard.wide) * 2 < 80));
});

test("nothing grows where there is no paving, or too little of it", () => {
  assert.equal(planBeds(yardOf([0, 0, 1, 1], () => NONE)).length, 0);
  assert.equal(planBeds(yardOf([0, 0, 1, 1], () => LAWN)).length, 0);
  assert.equal(planBeds(yardOf([0, 0, 1, 1], (x) => (x % 12 < 4 ? PAVED : NONE))).length, 0, "a passage of 4 m");
});

test("two chunks agree on the beds along their border", () => {
  // As far apart as in region.js, so that their grids meet as they do there.
  const paved = () => PAVED,
    margin = 0.14,
    [wide, deep] = [2.4, 1.84],
    yard = (x) => yardOf([x - margin, -margin, wide + 2 * margin, deep + 2 * margin], paved),
    left = planBeds(yard(0)),
    right = planBeds(yard(wide));
  let same = 0, all = 0;
  for (let z = 5; z < 270; z += 1.7)
    for (const x of [-3, -0.4, 0.4, 3].map((d) => wide * METRES + d)) {
      all++;
      if (holds(left, x, z) === holds(right, x, z)) same++;
    }
  // Their grids may be off by part of a pixel, which moves an edge by a hand.
  assert.ok(same / all > 0.96, `${same} of ${all}`);
});

test("whatever stands on the yards or runs through them is cut out", () => {
  const calls = [],
    ctx = new Proxy({}, {
      get: (own, key) => own[key] ?? ((...args) => calls.push([key, ...args, own.lineWidth])),
    });
  const box = [0, 1, 0, 1],
    far = [9, 10, 9, 10],
    p = [[0.2, 0.2], [0.4, 0.2], [0.4, 0.4]];
  const map = {
    buildings: [{ p, box }, { p, box, shop: true }, { p, box: far }],
    roads: [{ p, box, w: 12, kind: "secondary" }, { p, box, w: 6, kind: "minor" }, { p, box, w: 3, kind: "path" }, { p, box: far, w: 5, kind: "rail" }],
    streams: [{ p, box, w: 6 }],
    areas: ["water", "pitch", "playground", "park"].map((kind) => ({ kind, rings: [p], box })),
  };
  cutYards(ctx, map, [0, 0, 1, 1], [[0.5, 0.6, 0.5, 0.6]]);
  assert.equal(ctx.fillStyle, BARE);
  assert.equal(ctx.strokeStyle, BARE);
  const strokes = calls.filter(([name]) => name === "stroke").map(([, width]) => width * METRES);
  // Walls, shops, the stream, the street with its pavements and the path.
  assert.equal(strokes.length, 6);
  assert.ok(strokes[1] > strokes[0], "guests need room before a shop");
  assert.ok(strokes[2] >= 6 + 2 * 7, "a stream has its banks");
  assert.ok(strokes[3] >= 12 + 2 * 6, "a main street stays free, with its trees and all who walk there");
  assert.ok(strokes[4] >= 6 + 2 * 2 && strokes[4] < 6 + 2 * 4, "the pavement of a lane, too");
  assert.ok(strokes[5] < 5);
  assert.equal(calls.filter(([name]) => name === "moveTo").length, 2 + 4 + 4, "far things and parks are left out");
  const ranges = [[0, 0.2, 0, 0.2], [5, 6, 5, 6]].map((b) => ({ box: b, p: [[b[0], b[2]], [b[1], b[2]], [b[1], b[3]]] }));
  calls.length = 0;
  cutYards(ctx, { ...map, ranges }, [0, 0, 1, 1], [[0.5, 0.6, 0.5, 0.6]]);
  assert.equal(calls.filter(([name]) => name === "moveTo").length, 2 + 4 + 4 + 1, "a driving range has no beds");
});

test("beds are painted with an edging below the lawn, within a chunk if asked", () => {
  const log = [],
    ctx = new Proxy({}, {
      get: (own, key) => own[key] ?? ((...args) => log.push([key, own.strokeStyle, own.fillStyle, args])),
    });
  paintBeds(ctx, []);
  assert.equal(log.length, 0);
  const ring = Float32Array.from([0, 0, 0.1, 0, 0.1, 0.1, 0, 0.1]);
  paintBeds(ctx, [ring], [0, 0, 1, 1]);
  const names = log.map(([name]) => name);
  assert.ok(names.indexOf("clip") < names.indexOf("moveTo"));
  assert.ok(names.indexOf("stroke") < names.indexOf("fill"));
  assert.equal(names.filter((name) => name === "quadraticCurveTo").length, 4);
  assert.equal(names.filter((name) => name === "save").length, names.filter((name) => name === "restore").length);
  // The ground shader takes blue tones for water.
  const [, , lawn] = log.find(([name]) => name === "fill"),
    [r, g, b] = lawn.match(/\w\w/g).map((n) => parseInt(n, 16));
  assert.ok(g > r && g > b && b < r + 13);
});

test("no slip of a lawn lies about on its own, and what is left out has no plants either", () => {
  // Alleys of all widths, and squares.
  const rect = [0, 0, 4, 4],
    yard = yardOf(rect, (x, z) => ((x % 60 < 6 + (x / 60) * 3 && x % 60 > 0.5) || (z % 90 < 40 && x % 60 > 25 && x % 60 < 55) ? PAVED : NONE)),
    beds = planBeds(yard);
  assert.ok(beds.length > 8, `${beds.length} beds`);
  let inner = 0;
  for (const ring of beds) {
    const p = pairs(ring),
      next = (i) => p[(i + 1) % p.length],
      twice = p.reduce((sum, [x, z], i) => sum + x * next(i)[1] - z * next(i)[0], 0),
      round = p.reduce((sum, [x, z], i) => sum + Math.hypot(next(i)[0] - x, next(i)[1] - z), 0);
    if (twice > 0) inner++;
    else assert.ok(-twice / 2 >= 24 - 0.1 && -twice / round >= SLIM - 0.01, `${-twice / 2} m2, ${-twice / round} m wide`);
  }
  assert.ok(inner < beds.length / 2, "holes are few, or the direction is wrong");
  for (let n = 0; n < yard.codes.length; n++)
    if (yard.codes[n] === LAWN) assert.ok(holds(beds, (((n % yard.wide) + 0.5) / density) * METRES, ((Math.floor(n / yard.wide) + 0.5) / density) * METRES));
});
