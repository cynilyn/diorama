// Mapped pitches follow sloping ground, with their lines and goals, and without a base.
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
  RISE = 1.65 / UNIT,
  LIFT = 0.05 * RISE;
const facades = createFacades({ ground: () => 0, unit: UNIT, vertical: RISE });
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
const pitch = (length, width, kind = "pitch") => {
  const a = length / 2 / UNIT,
    b = width / 2 / UNIT;
  const box = [6 - a, 6 + a, 4 - b, 4 + b];
  return {
    kind,
    rings: [[[box[0], box[2]], [box[1], box[2]], [box[1], box[3]], [box[0], box[3]]]],
    box,
  };
};
function build(ground, compact, areas = [pitch(70, 45)]) {
  const map = { buildings: [], streams: [], roads: [], areas },
    batch = new Batch();
  const { details } = addNeighborhood(
    batch, { x: 0, z: 0, roads: [], major: [] }, map, ground, compact, [],
  );
  const { position: p, normal: n } = batch,
    vertices = [];
  for (let i = 0; i < p.length; i += 3)
    vertices.push({ over: p[i + 1] - ground(p[i], p[i + 2]), normal: n.slice(i, i + 3) });
  return { vertices, details, batch };
}
// Terrain like that of region.js: triangles on a 60 m grid, here with folds of a metre.
const GRID = 0.4;
const corner = (i, j) => ((((i * 7 + j * 5) % 4) + 4) % 4) * 0.35 * RISE;
function folded(x, z) {
  const i = Math.floor(x / GRID),
    j = Math.floor(z / GRID),
    a = x / GRID - i,
    b = z / GRID - j;
  return a + b <= 1
    ? corner(i, j) * (1 - a - b) + corner(i + 1, j) * a + corner(i, j + 1) * b
    : corner(i + 1, j + 1) * (a + b - 1) + corner(i + 1, j) * (1 - b) + corner(i, j + 1) * (1 - a);
}
/** Low edges all around, and nothing sunk between the corners of a triangle. */
function hugs({ batch: { position: p, normal: n, index } }, ground, low, high) {
  let edges = 0;
  for (let i = 0; i < index.length; i += 3) {
    const ids = index.slice(i, i + 3);
    const points = ids.map((k) => p.slice(k * 3, k * 3 + 3));
    points.push([0, 1, 2].map((k) => (points[0][k] + points[1][k] + points[2][k]) / 3));
    const over = points.map(([x, y, z]) => (y - ground(x, z)) / RISE);
    const up = n[ids[0] * 3 + 1];
    if (up > 0.5) assert.ok(Math.min(...over) > low, `A surface at ${Math.min(...over)} m`);
    // Only the edges of the grounds themselves reach this deep.
    if (Math.abs(up) < 1e-6 && Math.min(...over) < -1) {
      edges++;
      assert.ok(Math.max(...over) < high, `An edge of ${Math.max(...over)} m`);
    }
  }
  assert.ok(edges > 0, "No edges");
}

for (const compact of [false, true]) {
  const device = compact ? "compact" : "desktop";
  // About five metres of fall from corner to corner.
  const slope = (x, z) => 0.08 * x + 0.06 * z;

  test(`a pitch and all on it follow the slope (${device})`, () => {
    const { vertices, details } = build(slope, compact);
    assert.ok(details.some((d) => d.kind === "football"));
    // The pitch itself comes first: four walls of four corners, then its surface.
    for (const { over } of vertices.slice(0, 16))
      assert.ok(over > -0.0201 && over < LIFT + 1e-6, `A wall at ${over / RISE} m`);
    for (const { over } of vertices.slice(16, 20)) assert.ok(Math.abs(over - LIFT) < 1e-6);
    // Equipment is rooted a little below the ground, everything else lies on the surface.
    for (const { over } of vertices.slice(20))
      assert.ok(over > LIFT - 1e-6 || Math.abs(over - LIFT + 0.15 * RISE) < 1e-6, "A buried detail");
    assert.ok(vertices.slice(20).some(({ over }) => over < 0), "Equipment without roots");
    const lines = vertices.filter(({ over }) => Math.abs(over - LIFT - 0.042 * RISE) < 1e-6);
    assert.ok(lines.length > 20, `${lines.length} vertices of lines`);
    const l = Math.hypot(0.08, 1, 0.06);
    [-0.08 / l, 1 / l, -0.06 / l].forEach((k, i) =>
      assert.ok(Math.abs(vertices[16].normal[i] - k) < 1e-6),
    );
  });

  test(`a pitch inside another one lies on it (${device})`, () => {
    const gentle = (x, z) => slope(x, z) / 2;
    const { vertices } = build(gentle, compact, [pitch(140, 80), pitch(70, 45)]);
    const inner = 2 * LIFT;
    assert.ok(vertices.some(({ over }) => Math.abs(over - inner) < 1e-6), "No inner pitch");
    for (const { over } of vertices) assert.ok(over > -0.0201);
  });

  test(`a ground that is mapped twice is built once, with a court inside it (${device})`, () => {
    const flat = () => 0,
      size = ({ batch }) => batch.position.length,
      ground = pitch(140, 80),
      court = pitch(30, 17);
    const once = build(flat, compact, [ground, court]);
    assert.equal(size(build(flat, compact, [ground, pitch(139, 79), court])), size(once));
    // A field that gives way to the one inside the lanes does not lift the court any higher.
    const track = pitch(147, 88);
    track.rings = [[-1, 1].flatMap((side) => Array.from({ length: 9 }, (_, i) => {
      const t = Math.PI * (i / 8 - 0.5) + (side < 0 ? Math.PI : 0);
      return [6 + (side * 29.5 + Math.cos(t) * 44) / UNIT, 4 + (Math.sin(t) * 44) / UNIT];
    }))];
    const top = ({ vertices }) => Math.max(...vertices.map(({ over }) => over));
    assert.equal(top(build(flat, compact, [track, pitch(110, 74), court])), top(build(flat, compact, [track, court])));
  });

  for (const [name, area, kind] of [
    ["football pitch", pitch(70, 45), "football"],
    ["basketball court", pitch(30, 17), "basketball"],
    ["playground", pitch(24, 13, "playground"), "playground"],
  ])
    test(`a ${name} bends with folded terrain (${device})`, () => {
      const built = build(folded, compact, [area]);
      assert.ok(built.details.some((d) => d.kind === kind), `No ${kind}`);
      assert.ok(built.batch.position.every(Number.isFinite));
      // The apron lies 2 cm above the ground, a surface 5 cm, or 7 cm where it stays flat.
      hugs(built, folded, 0.015, 0.075);
    });

  test(`the yard of a school bends with folded terrain (${device})`, () => {
    const built = build(folded, compact, [{ ...pitch(160, 160, "school"), level: "2" }, pitch(74, 48)]);
    assert.ok(built.vertices.length > 100, "a yard with its goals");
    hugs(built, folded, 0.015, 0.1);
  });

  test(`a pitch inside another one bends with it (${device})`, () => {
    const built = build(folded, compact, [pitch(140, 80), pitch(70, 45)]);
    hugs(built, folded, 0.049, 0.101);
  });

  test(`a court follows a rounded hill (${device})`, () => {
    const hill = (x, z) => -6 * RISE * ((x - 6) ** 2 + (z - 4) ** 2) * 4;
    const built = build(hill, compact, [pitch(60, 40)]);
    assert.ok(built.vertices.length > 0);
    hugs(built, hill, 0.015, 0.12);
  });

  test(`no pitch stands on a high base over a bank (${device})`, () => {
    const { vertices, details } = build((x) => (x > 6 ? 4 * RISE : 0), compact);
    assert.equal(vertices.length, 0);
    assert.equal(details.length, 0);
  });
}
