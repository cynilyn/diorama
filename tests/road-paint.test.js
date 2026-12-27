import test from "node:test";
import assert from "node:assert/strict";
import { GRID, ORIGIN } from "#engine/terrain-grid.js";
import { covers, flatPieces, remaining, ROAD, ROAD_BUDGET, ROAD_LIFT, addRoadPaint, roadPaintSteps } from "#engine/road-paint.js";

const { createStreetIndex } = await import("#engine/regional-streets.js");

const METRES = 150;
const SIZE = [4, 4]; // units of the test chunk
// Everything below is in metres; the map wants units.
const road = (kind, w, points, bridge = false) => ({
  kind, w, bridge, p: points.map((q) => q.map((n) => n / METRES)),
});
const street = (w = 12) => road("secondary", w, [[-150, 0], [150, 0]]);

/** The pieces of a chunk around 0, 0, each with its corners in metres and its tone. */
function paint(roads, { crossings = [], compact = false, ground = () => 0, chunk = { x: -2, z: -2 } } = {}) {
  const map = { roads, buildings: [] },
    vertices = [];
  const batch = {
    index: [],
    push(x, y, z, nx, ny, nz, c, u, v, kind) {
      vertices.push({ x: x * METRES, y, z: z * METRES, ny, c, kind });
      return vertices.length - 1;
    },
  };
  const count = addRoadPaint(
    batch, { ...chunk, roads }, createStreetIndex(map, ground),
    crossings.map((q) => q.map((n) => n / METRES)), SIZE, compact,
  );
  assert.equal(count, vertices.length);
  assert.ok(vertices.every((v) => v.kind === ROAD));
  const triangles = [];
  for (let i = 0; i < batch.index.length; i += 3)
    triangles.push(batch.index.slice(i, i + 3).map((n) => vertices[n]));
  return { triangles, vertices };
}
const toneOf = ({ r, g, b }) => (r - b > 0.4 ? "yellow" : b - r > 0.3 ? "blue" : b > 0.75 ? "white" : "stone");
/** The tones that cover a place, in metres, seen from above. */
function at({ triangles }, x, z) {
  const found = new Set();
  for (const t of triangles) {
    if (!t[0].ny) continue; // the upright face of a kerb
    const inside = t.every((a, i) => {
      const b = t[(i + 1) % 3];
      return (b.z - a.z) * (x - a.x) - (b.x - a.x) * (z - a.z) >= -1e-6;
    });
    if (inside) found.add(toneOf(t[0].c));
  }
  return [...found];
}
const some = (drawn, tone, z, from, to) => {
  for (let x = from; x <= to; x += 0.5) if (at(drawn, x, z).includes(tone)) return true;
  return false;
};

test("a line is cut where another road covers it", () => {
  const side = { sa: 50, ta: 0, sb: 50, tb: 40, l: 40, us: 0, ut: 1 };
  assert.deepEqual(covers(side, 5, 3, false), [47, 53]);
  assert.equal(covers(side, -5, 3, false), null, "the far side goes on");
  assert.deepEqual(covers(side, 0, 7, true), [43, 57]);
  assert.deepEqual(remaining(0, 100, [[43, 57], null, [90, 120]]), [[0, 43], [57, 90]]);
});

test("four lanes have a double yellow middle, dashed lanes, edge lines, kerbs and pavements", () => {
  const drawn = paint([street(12)]);
  for (let x = -140; x <= 140; x += 7) {
    for (const z of [-0.24, 0.24]) assert.deepEqual(at(drawn, x, z), ["yellow"], `middle at ${x}`);
    for (const side of [-1, 1]) {
      assert.deepEqual(at(drawn, x, side * 5.45), ["white"], `edge at ${x}`);
      assert.deepEqual(at(drawn, x, side * 6.15), ["stone"], `kerb at ${x}`);
      assert.deepEqual(at(drawn, x, side * 7.2), ["stone"], `pavement at ${x}`);
    }
  }
  assert.ok(some(drawn, "white", 3, 20, 28));
  let gaps = 0;
  for (let x = 20; x < 100; x += 0.5) if (!at(drawn, x, 3).length) gaps++;
  assert.ok(gaps > 80 && gaps < 120, "3 m of paint in 8 m");
});

test("six lanes have two dashed lines on each side, where the traffic parts", () => {
  const drawn = paint([{ ...street(22), flow: { oneway: 0, lanes: 6, bus: false } }]);
  for (const side of [-1, 1]) {
    for (const z of [22 / 6, 22 / 3]) assert.ok(some(drawn, "white", side * z, -20, 20), `${side * z}`);
    assert.ok(!some(drawn, "white", (side * 22) / 4, -20, 20), "none as for four lanes");
  }
});

test("small streets have kerbs only, and driveways stay plain", () => {
  const minor = paint([road("minor", 6, [[-150, 0], [150, 0]])]);
  assert.deepEqual(at(minor, 10, 0), []);
  assert.deepEqual(at(minor, 10, 3.15), ["stone"]);
  assert.equal(paint([road("service", 4, [[-150, 0], [150, 0]])]).vertices.length, 0);
});

test("junctions stay clean", () => {
  const cross = paint([street(12), road("tertiary", 9, [[0, -150], [0, 150]])]);
  for (let x = -4; x <= 4; x += 0.5)
    for (let z = -5.5; z <= 5.5; z += 0.5) assert.deepEqual(at(cross, x, z), [], `${x}, ${z}`);
  assert.ok(some(cross, "yellow", 0.24, 15, 20));
  // At the foot of a T the far kerb and the far edge line go on.
  const tee = paint([street(12), road("minor", 6, [[0, 0], [0, 150]])]);
  assert.deepEqual(at(tee, 0, -5.45), ["white"]);
  assert.deepEqual(at(tee, 0, -6.15), ["stone"]);
  for (const z of [5.45, 6.15, 7.2]) assert.deepEqual(at(tee, 0, z), []);
});

test("crossings interrupt the lines", () => {
  const drawn = paint([street(12)], { crossings: [[30, 1]] });
  for (const z of [0.24, 3, 5.45]) for (const x of [25, 30, 35]) assert.deepEqual(at(drawn, x, z), []);
  assert.deepEqual(at(drawn, 38, 0.24), ["yellow"]);
  assert.deepEqual(at(drawn, 30, 6.15), ["stone"]);
});

test("a street goes on through bends and where the map cuts it", () => {
  const bend = paint([road("secondary", 12, [[-150, 0], [0, 0], [120, 60]])]);
  // Just before and after the bend, on the bisector's outer and inner side.
  for (const x of [-3, -0.1, 0.1]) assert.ok(at(bend, x, -6.15).length, `outer kerb at ${x}`);
  const whole = paint([street(12)]),
    parts = paint([
      road("secondary", 12, [[-150, 0], [0, 0]]),
      road("secondary", 12, [[0, 0], [150, 0]]),
    ]);
  for (const z of [-0.24, 5.45, 6.15, 7.2])
    for (const x of [-3, -0.5, 0.5, 3]) assert.deepEqual(at(parts, x, z), at(whole, x, z));
});

test("the dashes between lanes keep their rhythm where the map cuts a road", () => {
  const dashes = (roads) => {
    const drawn = paint(roads),
      list = [];
    for (let x = -140; x <= 140; x += 0.5) if (at(drawn, x, 3).includes("white")) list.push(x);
    return list;
  };
  const whole = dashes([street(12)]);
  assert.ok(whole.length > 40 && whole.length < 400);
  // Neither length is a whole number of dashes, and the pieces may come in any order.
  const parts = [[-150, -63.4], [-63.4, 21.7], [21.7, 150]].map(([a, b]) => road("secondary", 12, [[a, 0], [b, 0]]));
  assert.deepEqual(dashes(parts), whole);
  assert.deepEqual(dashes([parts[2], parts[0], parts[1]]), whole);
});

test("kerbs and pavements end at the wall of a cutting beside them", () => {
  // Both lie below the street, and only one of them in a cutting.
  const below = { ...road("secondary", 6, [[-20, 11], [20, 11]]), levels: [-0.02, -0.04] };
  const beside = paint([street(12), below]),
    cut = paint([street(12), { ...below, sunk: true }]);
  // The wall reaches out to 11 - 3 - 1.25 m from the middle of the street.
  for (const x of [-10, 0, 10]) {
    assert.deepEqual(at(beside, x, 7.2), ["stone"]);
    assert.deepEqual(at(cut, x, 7.2), []);
    for (const z of [-7.2, 6.15]) assert.deepEqual(at(cut, x, z), ["stone"]);
  }
  assert.deepEqual(at(cut, 60, 7.2), ["stone"]);
});

test("divided roads have their yellow line at the median and no pavement on it", () => {
  const drawn = paint([
    road("primary", 14, [[-150, 10], [150, 10]]), // traffic keeps right
    road("primary", 14, [[150, -10], [-150, -10]]),
  ]);
  for (const side of [-1, 1]) {
    assert.deepEqual(at(drawn, 20, side * 3.45), ["yellow"]);
    assert.deepEqual(at(drawn, 20, side * 16.45), ["white"]);
    assert.ok(some(drawn, "white", side * 10, 20, 28));
    assert.deepEqual(at(drawn, 20, side * 18.2), ["stone"]);
    assert.deepEqual(at(drawn, 20, side * 1.8), []);
  }
});

test("a bus lane in the middle has its own colours and leaves the street its pavement", () => {
  const known = (kind, w, p, oneway, bus = false) => {
    const o = { ...road(kind, w, p), flow: { oneway, lanes: 0, bus }, major: true, ramp: false };
    return o;
  };
  // One direction: two lanes at the kerb and the bus lane to their left.
  const east = [[-150, 10], [150, 10]],
    bus = [[-150, 3], [150, 3]];
  const drawn = paint([
    known("tertiary", 7.6, east, 1),
    known("tertiary", 4.2, bus, 1, true),
    known("tertiary", 4.2, [[-150, -3], [150, -3]], -1, true),
    known("tertiary", 7.6, [[-150, -10], [150, -10]], -1),
  ]);
  for (const side of [-1, 1]) {
    assert.deepEqual(at(drawn, 20, side * 1.35), ["yellow"], "toward the other bus lane");
    assert.deepEqual(at(drawn, 20, side * 4.55), ["blue"], "toward the street");
    assert.deepEqual(at(drawn, 20, side * 13.25), ["white"], "at the kerb");
    assert.deepEqual(at(drawn, 20, side * 15), ["stone"], "the pavement");
    assert.deepEqual(at(drawn, 20, side * 3), [], "one lane needs no dashes");
  }
  // On its own, a one-way street has a pavement on both sides and nothing yellow.
  const alone = paint([known("tertiary", 7.6, [[-150, 0], [150, 0]], 1)]);
  for (const z of [-5, 5]) assert.deepEqual(at(alone, 20, z), ["stone"]);
  assert.ok(!some(alone, "yellow", -3.35, -100, 100) && some(alone, "white", -3.35, -100, 100));
});

test("a bus lane that joins the street ends there, and the line between them opens", () => {
  const known = (w, p, oneway, bus = false) =>
    ({ ...road("tertiary", w, p), flow: { oneway, lanes: 0, bus }, major: true, ramp: false });
  // It joins at 20, where the street has no point of its own. Drawn backwards it is the same.
  const lane = [[-150, 3], [-60, 3], [20, 10]];
  for (const turned of [false, true]) {
    const drawn = paint([
      known(7.6, [[-150, 10], [150, 10]], 1),
      turned ? known(4.2, [...lane].reverse(), -1, true) : known(4.2, lane, 1, true),
      known(7.6, [[-150, -10], [150, -10]], -1),
    ]);
    const tones = (x, from, to) => {
      const found = new Set();
      for (let z = from; z <= to; z += 0.04) for (const tone of at(drawn, x, z)) found.add(tone);
      return [...found];
    };
    assert.ok(tones(-100, 3, 6).includes("blue"));
    for (let x = -30; x < 60; x += 1.5) assert.ok(!tones(x, 6.6, 14).includes("blue"), `blue at ${x}`);
    assert.ok(!tones(-14, 6.4, 7.4).length, "open where the lane enters");
    for (const x of [-100, 60]) assert.ok(tones(x, 6, 7.4).length, `the line of the street at ${x}`);
    assert.ok(tones(60, 13, 13.6).includes("white"));
  }
  // Two that only run side by side keep all of their lines, even where they are mapped too close,
  const apart = paint([known(7.6, [[-150, 10], [150, 10]], 1), known(4.2, [[-150, 5], [150, 5]], 1, true)]);
  for (const x of [-100, 0, 100]) assert.ok(at(apart, x, 6.55).includes("blue"), `${x}`);
  // and so do the two ways of a street that part at an island.
  const fork = paint([known(7.6, [[-150, 0], [-20, 10], [150, 10]], 1), known(7.6, [[-150, 0], [-20, -10], [150, -10]], -1)]);
  assert.ok([-1.5, -1.6, -1.7, -1.8, -1.9, -2].some((z) => some(fork, "yellow", z, -131, -129)));
});

test("bridges keep their lanes over the street below", () => {
  const drawn = paint([road("primary", 14, [[0, -150], [0, 150]], true), street(12)]);
  assert.ok(at(drawn, 0.24, 0).includes("yellow"), "on the deck");
  assert.ok(at(drawn, 0, 0.24).includes("yellow"), "below it");
  const deck = drawn.vertices.filter((v) => Math.abs(v.x) < 1 && Math.abs(v.z) > 20 && toneOf(v.c) === "yellow");
  assert.ok(deck.length && deck.every((v) => v.y > ROAD_LIFT * 5));
});

test("paint lies flat on the ground and pavements a kerb above it, below those of a walk", () => {
  const bumps = [0, 0.03, -0.02, 0.05, 0.01].map((n) => (n * GRID) / 0.4);
  const height = (i, j) => bumps[(((i * 3 + j * 7) % 5) + 5) % 5];
  // Triangle interpolation as in region.js.
  const ground = (x, z) => {
    const [u, v] = [(x - ORIGIN[0]) / GRID, (z - ORIGIN[1]) / GRID],
      [i, j] = [Math.floor(u), Math.floor(v)],
      [a, b] = [u - i, v - j];
    return a + b <= 1
      ? height(i, j) * (1 - a - b) + height(i + 1, j) * a + height(i, j + 1) * b
      : height(i + 1, j + 1) * (a + b - 1) + height(i + 1, j) * (1 - b) + height(i, j + 1) * (1 - a);
  };
  const { triangles } = paint([road("secondary", 12, [[-150, -40], [20, 10], [150, 90]])], { ground });
  const tops = triangles.filter(([a]) => a.ny);
  assert.ok(tops.length > 50);
  const KERB = 0.15 * (1.65 / METRES);
  let full = 0;
  for (const [a, b, c] of tops) {
    const stone = toneOf(a.c) === "stone";
    assert.equal(a.ny, 1);
    assert.ok((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0);
    for (const [p, q, r] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3]]) {
      const [x, y, z] = ["x", "y", "z"].map((k) => a[k] * p + b[k] * q + c[k] * r);
      const lift = y - ground(x / METRES, z / METRES);
      if (!stone) assert.ok(Math.abs(lift - ROAD_LIFT) < 1.05e-4, `lift ${lift}`);
      assert.ok(lift > ROAD_LIFT - 1.05e-4 && lift < ROAD_LIFT + KERB + 1.05e-4, `lift ${lift}`);
      if (Math.abs(lift - ROAD_LIFT - KERB) < 1.05e-4) full++;
    }
  }
  assert.ok(full > 50, `${full} places on a full kerb`);
  assert.ok(ROAD_LIFT < 0.00035);
});

test("outlines keep their area when they are cut", () => {
  const area = (p) =>
    Math.abs(p.reduce((sum, [x, z], i) => {
      const [u, v] = p[(i + 1) % p.length];
      return sum + (x * v - u * z) / 2;
    }, 0));
  const outline = [[0.1, 0.9], [1.3, 0.9], [1.3, 0.1], [0.1, 0.1]];
  assert.equal(flatPieces(outline, (x, z) => 0.1 * x - z).length, 1, "a slope needs no cut");
  const pieces = flatPieces(outline, (x, z) => 0.1 * Math.sin(3 * x + z));
  assert.ok(pieces.length > 8);
  assert.ok(Math.abs(pieces.reduce((sum, p) => sum + area(p), 0) - 0.96) < 1e-6);
});

test("neighbouring chunks meet at their border without overlap", () => {
  const roads = [street(12)];
  const left = paint(roads, { chunk: { x: -4, z: -2 } }),
    right = paint(roads, { chunk: { x: 0, z: -2 } });
  assert.ok(Math.max(...left.vertices.map((v) => v.x)) <= 1e-6);
  assert.ok(Math.min(...right.vertices.map((v) => v.x)) >= -1e-6);
  assert.deepEqual(at(left, -0.1, 0.24), ["yellow"]);
  assert.deepEqual(at(right, 0.1, 0.24), ["yellow"]);
});

test("a dense chunk stays within budget and keeps its lane paint", () => {
  const roads = [];
  for (let i = 0; i < 40; i++)
    roads.push(road("secondary", 12, [[-300, -295 + i * 15], [300, -295 + i * 15]]));
  for (const compact of [false, true]) {
    const drawn = paint(roads, { compact });
    assert.ok(drawn.vertices.length <= ROAD_BUDGET[compact ? "compact" : "desktop"]);
    assert.ok(drawn.vertices.some((v) => toneOf(v.c) === "yellow"));
  }
});

test("the paint of a chunk comes in short steps that add up to the same", () => {
  // Many side streets across a main one, more than one step lays out.
  const roads = [street(), ...Array.from({ length: 60 }, (_, i) =>
    road("minor", 6, Array.from({ length: 30 }, (_, k) => [-290 + i * 9.7, -290 + k * 20])))];
  for (const compact of [false, true]) {
    const chunk = { x: -2, z: -2, roads },
      index = createStreetIndex({ roads, areas: [], buildings: [] }, () => 0);
    const record = () => ({ position: [], index: [], push(...v) { return this.position.push(v) - 1; } });
    const [whole, pieces] = [record(), record()];
    const count = addRoadPaint(whole, chunk, index, [], SIZE, compact);
    const steps = roadPaintSteps(pieces, chunk, index, [], SIZE, compact);
    let n = 0, step;
    while (!(step = steps.next()).done) n++;
    // Laying out 1,740 segments takes two of them, cutting their strips most of the others.
    // They go down with every limit that is lifted.
    assert.equal(n, compact ? 14 : 32);
    assert.equal(step.value, count);
    assert.equal(count, compact ? 17010 : 49670, "a change of the geometry, if meant, goes here");
    assert.ok(count > 1000 && count <= ROAD_BUDGET[compact ? "compact" : "desktop"]);
    assert.deepEqual(pieces.index, whole.index);
    assert.deepEqual(pieces.position, whole.position);
  }
});
