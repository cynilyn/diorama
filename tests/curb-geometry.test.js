// The raised pavements of the regional close-up: their tops, their faces and their cost.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { createHeights, facesOf, stationsOf, VERTICAL, weldFaces, weldTops } = await import("#engine/curb-geometry.js");
const { addRoadPaint, ROAD_BUDGET } = await import("#engine/road-paint.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");

const METRES = 150;
const slope = (x, z) => 0.03 * x + 0.05 * z;
// Synthetic streets are in metres; the map wants units.
const road = (kind, w, points, bridge = false) => ({
  kind, w, bridge, p: points.map((q) => q.map((n) => n / METRES)),
});

/** Triangles of a chunk around 0, 0, as tops and upright faces, with places in metres. */
function build(roads, { crossings = [], compact = false } = {}) {
  const index = createStreetIndex({ roads, buildings: [] }, slope),
    chunk = { x: -2, z: -2, roads },
    nodes = crossings.map((q) => q.map((n) => n / METRES)),
    vertices = [];
  const batch = {
    index: [],
    push(x, y, z, nx, ny, nz) {
      vertices.push({ x: x * METRES, y, z: z * METRES, h: (y - slope(x, z)) / VERTICAL, nx, ny, nz });
      return vertices.length - 1;
    },
  };
  const count = addRoadPaint(batch, chunk, index, nodes, [4, 4], compact);
  assert.equal(count, vertices.length);
  const triangles = [];
  for (let i = 0; i < batch.index.length; i += 3)
    triangles.push(batch.index.slice(i, i + 3).map((n) => vertices[n]));
  const height = createHeights(index, chunk, [4, 4], nodes);
  return {
    count,
    tops: triangles.filter(([a]) => a.ny),
    faces: triangles.filter(([a]) => !a.ny),
    height: (x, z) => height(x / METRES, z / METRES),
  };
}
/** Metres that the highest top at a place stands above the ground, or null. */
function topAt({ tops }, x, z) {
  let best = null;
  for (const [a, b, c] of tops) {
    const all = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    const u = ((b.z - z) * (c.x - x) - (b.x - x) * (c.z - z)) / all,
      v = ((c.z - z) * (a.x - x) - (c.x - x) * (a.z - z)) / all,
      w = 1 - u - v;
    if (Math.min(u, v, w) < -1e-7) continue;
    const h = a.h * u + b.h * v + c.h * w;
    if (best === null || h > best) best = h;
  }
  return best;
}
/** The part of the kerb line at z along which a face stands, as { from, to, high }. */
const facesAt = ({ faces }, z) =>
  faces
    .filter((t) => t.every((v) => Math.abs(v.z - z) < 1e-3))
    .map((t) => ({
      from: Math.min(...t.map((v) => v.x)), to: Math.max(...t.map((v) => v.x)),
      low: Math.min(...t.map((v) => v.h)), high: Math.max(...t.map((v) => v.h)), n: t[0],
    }));

test("strips are divided at slopes only, and follow them closely", () => {
  const curve = (s) => {
    const t = Math.max(0, Math.min(1, (Math.abs(s - 50) - 3) / 2.4));
    return 0.15 * t * t * (3 - 2 * t);
  };
  const at = stationsOf([[43, 57]], 0, 100, (s) => [curve(s)], 0.008);
  assert.ok(at.length >= 4 && at.length < 16, `${at.length} divisions`);
  assert.ok(at.every((s, i) => s > 40 && s < 60 && (!i || s > at[i - 1])));
  const all = [0, ...at, 100];
  for (let s = 0; s < 100; s += 0.1) {
    const j = all.findIndex((n) => n > s),
      [a, b] = [all[j - 1], all[j]];
    const straight = curve(a) + ((curve(b) - curve(a)) * (s - a)) / (b - a);
    assert.ok(Math.abs(straight - curve(s)) < 0.035, `${straight} at ${s}`);
  }
  assert.deepEqual(stationsOf([[43, 57]], 0, 100, () => [0.15], 0.008), [], "Nothing changes");
});

test("a face looks away from its outline and shares its corners", () => {
  // Counted as road-paint.js does, so that the outline faces up.
  const outline = [[0, 1], [1, 1], [1, 0], [0, 0]];
  const faces = facesOf(outline, [0.15, 0.15, 0, 0], () => true);
  assert.equal(faces.length, 3, "None where both corners are level");
  for (const { a, b, nx, nz } of faces) {
    assert.ok(outline.includes(a) && outline.includes(b));
    assert.ok(((a[0] + b[0]) / 2 - 0.5) * nx + ((a[1] + b[1]) / 2 - 0.5) * nz > 0);
  }
});
/**
 * Whether a place `s` metres along a segment and `at` to its right lies towards the other
 * carriageway of a divided road. This is asked at the place itself, not at the middle of
 * the segment: where the other carriageway has ended, a level place is still a miss.
 */
function onMedian(index, seg, s, at) {
  const { a, ux, uz } = seg,
    twin = index.twin(seg, a[0] + (ux * s) / METRES, a[1] + (uz * s) / METRES);
  return twin !== null && Math.sign(at) === -twin.travel;
}

test("a median ends with the other carriageway, and the outer side is never one", () => {
  const long = road("primary", 14, [[-150, 10], [150, 10]]),
    short = road("primary", 14, [[30, -10], [-150, -10]]),
    index = createStreetIndex({ roads: [long, short], buildings: [] }, slope);
  // The long one runs east; the short one is on its left, past its middle but not to its end.
  const [seg] = index.segments(long),
    [other] = index.segments(short);
  for (const s of [50, 150]) {
    assert.equal(onMedian(index, seg, s, -8), true);
    assert.equal(onMedian(index, seg, s, 8), false);
  }
  for (const at of [-8, 8]) assert.equal(onMedian(index, seg, 250, at), false, "Nothing is beside it here");
  assert.equal(onMedian(index, other, 90, -8), true);
  assert.equal(onMedian(index, other, 90, 8), false);
});

test("neighbouring pieces share corners, and one piece never folds onto itself", () => {
  const h = [0.15, 0.15, 0.15, 0.15];
  const pieces = [0, 1].map((n) => ({ p: [[n, 1], [n + 1, 1], [n + 1, 0], [n, 0]], h }));
  const { corners, fans } = weldTops(pieces);
  assert.equal(corners.length, 6);
  assert.deepEqual(fans.map((fan) => fan.map((i) => corners[i].q)), pieces.map(({ p }) => p));
  assert.equal(weldTops(pieces, ({ p }) => p[0][0]).corners.length, 8, "Styles stay apart");
  const tiny = weldTops([{ p: [[0, 0], [1e-12, 0], [1, 1]] }]);
  assert.equal(new Set(tiny.fans[0]).size, 3);
  const walls = weldFaces(pieces.flatMap(({ p }) => facesOf(p, h, (i) => i === 0 || i === 2)));
  assert.equal(walls.length, 2, "Front and back");
  for (const { posts, spans } of walls) assert.deepEqual([posts.length, spans.length], [3, 2]);
});

test("a phone too full for its major pavements thins dashes by whole roads, and nothing else", (t) => {
  const roads = [];
  // Four-lane streets in short blocks: each has a middle, two edge lines and two dashed ones.
  // Neighbours differ in width, so that they do not pass for one divided road.
  for (let i = -16; i <= 16; i++)
    for (let j = -4; j < 4; j++)
      roads.push(road("secondary", i % 2 ? 13 : 12, [[j * 70 + 4, i * 18], [j * 70 + 66, i * 18]]));
  const drawn = build(roads, { compact: true });
  assert.ok(drawn.count <= ROAD_BUDGET.compact);
  const painted = (x, z) => topAt(drawn, x, z) !== null;
  const dashed = [0, 0, 0, 0];
  let whole = 0;
  for (const { p, w } of roads) {
    const [[from, z], [to]] = p.map((q) => q.map((n) => n * METRES));
    const middle = (from + to) / 2,
      edge = w / 2 - 0.55;
    for (const at of [0, -edge, edge]) assert.ok(painted(middle, z + at), `No line at ${middle}, ${z + at}`);
    for (const side of [-1, 1])
      assert.ok(topAt(drawn, middle, z + side * (w / 2 + 1)) > 0.1, `Level pavement at ${middle}, ${z}`);
    // Dashes of 8 m in every 22 m, from the start of the road.
    const marks = [4, 26, 48].flatMap((s) => [-w / 4, w / 4].map((at) => painted(from + s, z + at)));
    assert.ok(marks.every((mark) => mark === marks[0]), `Half the dashes at ${middle}, ${z}`);
    if (!marks[0]) continue;
    whole++;
    dashed[(middle > 0 ? 1 : 0) + (z > 0 ? 2 : 0)]++;
  }
  t.diagnostic(`${drawn.count} vertices; dashes on ${whole} of ${roads.length} roads, ${dashed.join("/")} by quarter`);
  assert.ok(whole < roads.length, "The chunk is not full enough for this test");
  assert.ok(dashed.every((n) => n > 0), "A quarter has lost all of its dashes");
});

test("a crowded phone gets plain ribbons with a face, in every part of the chunk", () => {
  const roads = [road("secondary", 12, [[-290, 5], [290, 5]])];
  // A grid of short blocks, far too many for kerbs and pavements of their own.
  for (let i = -9; i <= 9; i++)
    for (let j = -9; j < 9; j++) {
      roads.push(road("minor", 6, [[i * 31, j * 31], [i * 31, j * 31 + 31]]));
      roads.push(road("minor", 6, [[j * 31, i * 31 + 20], [j * 31 + 31, i * 31 + 20]]));
    }
  const drawn = build(roads, { compact: true });
  assert.ok(drawn.count <= ROAD_BUDGET.compact);
  assert.ok(facesAt(drawn, 11).length + facesAt(drawn, -1).length > 0, "No face on the main street");
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const here = ([a]) => a.x * sx > 20 && a.z * sz > 20;
      assert.ok(drawn.tops.some((t) => here(t) && t.every((v) => v.h > 0.1)), `No top at ${sx}, ${sz}`);
      assert.ok(drawn.faces.some(here), `No face at ${sx}, ${sz}`);
    }
});
