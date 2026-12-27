// Builds a small invented park, and lists where its details stand.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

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
const { createFacades } = await import("#engine/region-facades.js");
const { addNeighborhood, FITTINGS_CAP } = await import("#engine/neighborhood.js");
const { districtToy, lookAt } = await import("#engine/park-props.js");

const UNIT = 150,
  RISE = 1.65 / UNIT,
  CAP = { desktop: 18000, compact: 4200 };
const flat = () => 0;
const facades = createFacades({ ground: flat, unit: UNIT, vertical: 1.65 / UNIT });
class Batch {
  position = [];
  normal = [];
  color = [];
  facade = [];
  span = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind, span = [0, 0, 0, 0]) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.color.push(c.r * 255, c.g * 255, c.b * 255);
    this.facade.push(u, v, kind);
    this.span.push(...span);
  }
  add(p, foot, top, metres, wall, roof, kind) {
    const { pts, sides } = facades.sidesOf(p);
    for (const { a, b, nx, nz } of sides) {
      const n = this.position.length / 3;
      for (const [q, y] of [[a, foot], [a, top], [b, top], [b, foot]])
        this.push(q.x, y, q.y, nx, 0, nz, wall, 0, 0, kind);
      this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const first = this.position.length / 3;
    for (const a of pts) this.push(a.x, top, a.y, 0, 1, 0, roof, 0, 0, -1);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(pts, []))
      this.index.push(first + a, first + c, first + b);
  }
}
const area = (kind, x, z, length, width) => {
  const a = length / 2 / UNIT,
    b = width / 2 / UNIT;
  const ring = [[x - a, z - b], [x + a, z - b], [x + a, z + b], [x - a, z + b]];
  return { kind, rings: [ring], box: [x - a, x + a, z - b, z + b] };
};
const ROAD = 2.2;
/** A park with a road through it, a mapped playground, a pitch and a court. */
function park() {
  const map = {
    buildings: [],
    streams: [],
    areas: [
      area("park", 3, 3, 300, 300),
      area("playground", 6, 2, 24, 13),
      area("pitch", 6, 4, 70, 45),
      area("pitch", 6, 6, 30, 17),
    ],
    roads: [{ p: [[ROAD, 0], [ROAD, 9]], w: 8, kind: "minor", box: [ROAD, ROAD, 0, 9] }],
  };
  return { map, chunk: { x: 0, z: 0, roads: map.roads, major: [] } };
}
function build(compact) {
  const { map, chunk } = park(),
    batch = new Batch();
  return { batch, ...addNeighborhood(batch, chunk, map, flat, compact, []) };
}

for (const device of ["desktop", "compact"]) {
  const compact = device === "compact";
  test(`parks, playgrounds and courts get their details (${device})`, () => {
    const { batch, details, vertices } = build(compact);
    assert.ok(vertices <= CAP[device], `${vertices} vertices`);
    for (const kind of ["playground", "football", "basketball", "picnic"])
      assert.ok(details.some((d) => d.kind === kind), `No detail for ${kind}`);
    assert.ok(batch.position.every(Number.isFinite));
    const count = batch.position.length / 3;
    assert.ok(batch.index.every((i) => Number.isInteger(i) && i >= 0 && i < count));
  });
  test(`nothing reaches onto the road (${device})`, () => {
    const { position } = build(compact).batch;
    for (let i = 0; i < position.length; i += 3)
      assert.ok(Math.abs(position[i] - ROAD) > 4 / UNIT, `A vertex at ${position[i]}`);
  });
  test(`the same park comes out twice (${device})`, () => {
    const [a, b] = [build(compact), build(compact)];
    assert.deepEqual(a.batch, b.batch);
    assert.deepEqual(a.details, b.details);
  });
}

test("goals have nets and teams a shelter, beside the field and on top of the budget", () => {
  const pitches = (n) => Array.from({ length: n }, (_, i) => area("pitch", 1.2 + (i % 8) * 0.9, 1 + Math.floor(i / 8) * 0.9, 100, 64));
  const grow = (areas, compact) => {
    const batch = new Batch(),
      map = { buildings: [], streams: [], roads: [], areas };
    return { batch, ...addNeighborhood(batch, { x: 0, z: 0, roads: [], major: [] }, map, flat, compact, []) };
  };
  const { batch: { position }, vertices, fittings } = grow(pitches(1), false);
  assert.equal(position.length / 3, vertices + fittings);
  assert.ok(fittings > 300, `${fittings} vertices`);
  let nets = 0,
    roofs = 0;
  for (let i = vertices * 3; i < position.length; i += 3) {
    const u = Math.abs(position[i] - 1.2) * UNIT,
      v = (position[i + 2] - 1) * UNIT,
      h = position[i + 1] / RISE;
    assert.ok(u <= 50 && Math.abs(v) <= 32 && h > -0.2 && h < 2.6, `${u}, ${v}, ${h}`);
    // Behind the line of a goal, or behind the side line, 46 and 28 m from the middle.
    if (u > 45.9) nets++;
    else {
      assert.ok(v > 28.3, `on the field at ${u}, ${v}`);
      if (h > 2.2) assert.ok(v < 29.3, `a shelter opens to the field, on its high side: ${v}, ${h}`);
      roofs++;
    }
  }
  assert.ok(nets > 200 && roofs > 100, `${nets} of nets, ${roofs} of shelters`);
  // However many there are, nothing else gives way to them and they stay within their own cap.
  const many = grow(pitches(40), false);
  assert.ok(many.fittings > fittings && many.fittings <= FITTINGS_CAP);
  assert.ok(many.vertices <= CAP.desktop);
  assert.equal(grow(pitches(1), true).fittings, 0, "phones do without");
});

test("nobody invents a court, nor a playground where none is likely", () => {
  const kinds = (ground) => {
    const map = { buildings: [], streams: [], roads: [], areas: [ground] };
    const { details } = addNeighborhood(new Batch(), { x: 0, z: 0, roads: [], major: [] }, map, flat, false, []);
    return new Set(details.map(({ kind }) => kind));
  };
  for (const [kind, more, play] of [
    ["park", {}, false], // at a lake, say, where the map shows all there is
    ["park", { use: "children" }, true], // which has one by law
    ["school", { level: "1" }, true],
    ["school", { level: "k" }, true],
    ["school", { level: "2" }, false],
    ["school", { level: "3" }, false],
    ["school", {}, false],
  ]) {
    const found = kinds({ ...area(kind, 3, 3, 240, 200), ...more });
    assert.equal(found.has("playground"), play, `${kind} ${JSON.stringify(more)}: ${[...found]}`);
    assert.ok(!["basketball", "tennis", "small"].some((sport) => found.has(sport)), `${kind}: ${[...found]}`);
  }
});

test("a garden is planted with shrubs, and has no patch in a strong color", () => {
  const map = { buildings: [], streams: [], roads: [], areas: [area("park", 3, 3, 500, 500)] },
    batch = new Batch();
  const { details, shrubs, covers } = addNeighborhood(batch, { x: 0, z: 0, roads: [], major: [] }, map, flat, false, []);
  const gardens = details.filter(({ kind }) => kind === "garden");
  assert.ok(gardens.length && shrubs.length >= 16, `${gardens.length} gardens, ${shrubs.length} shrubs`);
  assert.ok(shrubs.every(([x, , z]) => covers(x, z)));
  const { position: p, normal, color, index } = batch;
  let strong = 0; // square metres that face the sky
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3),
      [x, z] = [p[3 * a], p[3 * a + 2]];
    if (normal[3 * a + 1] < 0.9 || !gardens.some((g) => Math.hypot(x - g.x, z - g.z) < 12 / UNIT)) continue;
    const { s } = new T.Color(...color.slice(3 * a, 3 * a + 3).map((v) => v / 255)).getHSL({}, T.SRGBColorSpace);
    if (s > 0.45)
      strong += Math.abs((p[3 * b] - x) * (p[3 * c + 2] - z) - (p[3 * c] - x) * (p[3 * b + 2] - z)) * UNIT ** 2 / 2;
  }
  assert.ok(strong < 1, `${strong} m² around ${gardens.length} gardens`);
});

test("a garden that the budget has no room for leaves no shrubs behind", () => {
  // Small parks side by side, more than a chunk may equip.
  const spots = Array.from({ length: 400 }, (_, i) => [0.4 + (i % 25) * 0.44, 0.4 + Math.floor(i / 25) * 0.44]),
    map = { buildings: [], streams: [], roads: [], areas: spots.map(([x, z]) => area("park", x, z, 60, 60)) };
  for (const compact of [false, true]) {
    const batch = new Batch(),
      { shrubs } = addNeighborhood(batch, { x: 0, z: 0, roads: [], major: [] }, map, flat, compact, []);
    const parks = new Set(shrubs.map(([x, , z]) => `${Math.floor((x - 0.18) / 0.44)} ${Math.floor((z - 0.18) / 0.44)}`));
    assert.ok(parks.size > 3 && parks.size < 200, `gardens in ${parks.size} parks`);
    // Every shrub stands in a bed, which has a corner within a few metres.
    const corners = new Set();
    for (let i = 0; i < batch.position.length; i += 3)
      corners.add(`${Math.floor((batch.position[i] * UNIT) / 4)} ${Math.floor((batch.position[i + 2] * UNIT) / 4)}`);
    const alone = shrubs.filter(([x, , z]) => {
      const [u, v] = [x, z].map((c) => Math.floor((c * UNIT) / 4));
      return ![-1, 0, 1].some((i) => [-1, 0, 1].some((j) => corners.has(`${u + i} ${v + j}`)));
    });
    assert.equal(alone.length, 0, `${alone.length} of ${shrubs.length} shrubs without a bed`);
  }
});

test("districts tell themselves apart by their toy", () => {
  const { accent, trim } = lookAt(0, 0);
  const shapes = ["lake", "station", "campus", "market", "roadside", "local"].map((id) => {
    const calls = [];
    const pen = Object.fromEntries(
      ["box", "bar", "roof", "slope"].map((name) => [
        name,
        (...args) => calls.push([name, ...args.filter((v) => !(v instanceof T.Color))]),
      ]),
    );
    districtToy(pen, { id, accent, trim });
    assert.ok(calls.length > 0, id);
    return JSON.stringify(calls);
  });
  assert.equal(new Set(shapes).size, shapes.length);
});
