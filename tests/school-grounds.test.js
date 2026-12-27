// What a phone draws of a school with a pitch in its yard.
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
const { addNeighborhood } = await import("#engine/neighborhood.js");

const UNIT = 150,
  CAP = 4200;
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
  const box = [x - a, x + a, z - b, z + b];
  return {
    kind,
    rings: [[[box[0], box[2]], [box[1], box[2]], [box[1], box[3]], [box[0], box[3]]]],
    box,
  };
};
// A small school that lies within one chunk, and pitches in others.
const areas = [{ ...area("school", 0.5, 0.5, 100, 90), level: "1" }, area("pitch", 0.6, 0.6, 60, 40)];
for (let i = 0; i < 8; i++) areas.push(area("pitch", 3 + i * 1.3, 0.5, 150, 85));

function build(focus) {
  const batch = new Batch(),
    map = { buildings: [], streams: [], roads: [], areas };
  return { ...addNeighborhood(batch, { x: 0, z: 0, roads: [], major: [] }, map, flat, true, [], focus), batch };
}

test("a school has the sand of its yard with two goals and its playground, within the budget of a phone", () => {
  const { vertices, batch } = build({ x: 0.5, z: 0.5 }),
    { position } = batch;
  assert.ok(vertices <= CAP, `${vertices} vertices`);
  assert.ok(position.length / 3 > 450, `${position.length / 3} vertices`);
  for (let i = 0; i < position.length; i += 3)
    assert.ok(Math.abs(position[i] - 0.5) < 0.34 && Math.abs(position[i + 2] - 0.5) < 0.31, "outside of its grounds");
});

test("the same view gives the same grounds, wherever its middle is", () => {
  const { position } = build({ x: 0.5, z: 0.5 }).batch;
  assert.deepEqual(build({ x: 0.5, z: 0.5 }).batch.position, position);
  assert.deepEqual(build(null).batch.position, position);
});

test("a basketball court has its two hoops, unless a modelled place really stands on it", () => {
  const pitch = { ...area("pitch", 0.6, 0.6, 28.8, 15.8), sport: "basketball" },
    [x0, x1, z0, z1] = pitch.box;
  pitch.box = [x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2]; // as region.js gives them, 30 m wider
  const tops = (clearing) => {
    const batch = new Batch(),
      map = { buildings: [], streams: [], roads: [], areas: [{ ...pitch }] };
    addNeighborhood(batch, { x: 0, z: 0, roads: [], major: [] }, map, flat, false, [clearing], null);
    const high = [];
    for (let i = 0; i < batch.position.length; i += 3) if (batch.position[i + 1] > (3.9 * 1.65) / UNIT) high.push(batch.position[i]);
    return high.map((x) => (x - 0.6) * UNIT);
  };
  // A pavilion 5 m beside it, and one in its middle.
  const beside = tops([x0, x0 + 0.05, z1 + 5 / UNIT, z1 + 15 / UNIT]);
  assert.ok(beside.some((x) => x < -11) && beside.some((x) => x > 11), `${beside.length} places above the boards`);
  assert.equal(tops([0.59, 0.61, 0.59, 0.61]).length, 0);
});
