// Draws the ground between made up apartment blocks through neighborhood.js, on uneven
// terrain, and measures it against the walls, streets and budgets.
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
const { PARKS_OUTSIDE } = await import("#engine/car-park-rules.js");
const { openRuns } = await import("#engine/courtyard-detail.js");
const { addNeighborhood } = await import("#engine/neighborhood.js");
const { paintLots, plannedLots } = await import("#engine/lot-surface.js");

const UNIT = 150,
  RISE = 1.65 / UNIT,
  CAP = { desktop: 18000, compact: 4200 };
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const boxed = (item, points, margin = 0.2) => {
  const xs = points.map(([x]) => x),
    zs = points.map(([, z]) => z);
  item.box = [
    Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin,
  ];
  return item;
};
const road = (kind, w, points, bridge = false) => {
  const p = units(points);
  return boxed({ kind, w, bridge, p }, p);
};
const house = (x, z, l = 50, d = 14) => {
  const p = units([[x, z], [x + l, z], [x + l, z + d], [x, z + d]]);
  return boxed({ p, h: 60, type: 1, parking: PARKS_OUTSIDE }, p);
};

/** The terrain of region.js: flat triangles between points as far apart as in this town, and as steep on any grid. */
const { GRID, ORIGIN } = await import("#engine/terrain-grid.js");
const heightOf = (i, j) => (GRID / 0.4) * (0.012 * Math.sin(i * 1.7) + 0.01 * Math.cos(j * 1.3 + i));
function ground(x, z) {
  const [u, v] = [(x - ORIGIN[0]) / GRID, (z - ORIGIN[1]) / GRID],
    [i, j] = [Math.floor(u), Math.floor(v)],
    [a, b] = [u - i, v - j];
  return a + b <= 1
    ? heightOf(i, j) * (1 - a - b) + heightOf(i + 1, j) * a + heightOf(i, j + 1) * b
    : heightOf(i + 1, j + 1) * (a + b - 1) + heightOf(i + 1, j) * (1 - b) + heightOf(i, j + 1) * (1 - a);
}

class Batch {
  position = [];
  normal = [];
  color = [];
  facade = [];
  span = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.color.push(c.r, c.g, c.b);
    this.facade.push(u, v, kind);
    this.span.push(0, 0, 0, 0);
    return this.position.length / 3 - 1;
  }
  add(p, foot, top, metres, wall, roof, kind) {
    const first = this.position.length / 3;
    for (const [x, z] of p) this.push(x, top, z, 0, 1, 0, roof, 0, 0, kind);
    for (let i = 2; i < p.length; i++) this.index.push(first, first + i - 1, first + i);
  }
}

/** Blocks between two streets, with a bent lane and a path that crosses it. */
function estate(ways = ["service", "path"]) {
  const land = units([[100, 100], [1300, 100], [1300, 900], [100, 900]]);
  const buildings = [];
  for (let i = 0; i < 8; i++) for (const z of [260, 340, 420]) buildings.push(house(200 + i * 80, z));
  const roads = [
    road("minor", 6, [[100, 220], [1300, 220]]),
    road("minor", 6, [[100, 480], [1300, 480]]),
    ...(ways.includes("service")
      ? [road("service", 4, [[185, 220], [185, 322], [600, 326], [860, 322], [860, 480]])]
      : []),
    // It runs through the wall of a block as well, where nothing may be drawn.
    ...(ways.includes("path") ? [road("path", 2, [[270, 220], [272, 400], [300, 430], [300, 480]])] : []),
  ];
  return {
    buildings, roads, streams: [], areas: [boxed({ kind: "residential", rings: [land] }, land)],
  };
}
function paint(map) {
  const ctx = new Proxy({}, { get: (o, key) => o[key] ?? (() => {}) });
  paintLots(ctx, map, { rect: [90, 90, 1, 1], unit: UNIT, detailed: false });
}
function build(map, compact, x = 0) {
  const batch = new Batch();
  const chunk = {
    x, z: 0, roads: map.roads,
    major: map.buildings.filter(({ box: b }) => {
      const at = (b[0] + b[1]) / 2;
      return at >= x && at < x + 10;
    }),
  };
  return { batch, ...addNeighborhood(batch, chunk, map, ground, compact, []) };
}
/** Triangles of one tone as three points each. */
function trianglesOf({ position, color, index }, hex) {
  const c = new T.Color(hex),
    found = [];
  for (let i = 0; i < index.length; i += 3) {
    const ids = index.slice(i, i + 3);
    if (ids.every((n) => [c.r, c.g, c.b].every((k, j) => Math.abs(color[n * 3 + j] - k) < 1e-9)))
      found.push(ids.map((n) => position.slice(n * 3, n * 3 + 3)));
  }
  return found;
}
const LANE = "#868b8b",
  WALK = "#ddd2bd",
  KERB = "#cfc7b8",
  LINE = "#f2f0e6";
const middle = (t) => [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);

for (const device of ["desktop", "compact"]) {
  const compact = device === "compact";
  test(`lanes and paths lie on the ground between the blocks (${device})`, () => {
    const map = estate();
    const { batch, courtyards, vertices } = build(map, compact);
    assert.ok(courtyards.lanes === 1 && courtyards.paths === 1, JSON.stringify(courtyards));
    assert.equal(vertices, batch.position.length / 3);
    assert.ok(vertices <= CAP[device], `${vertices} vertices`);
    assert.ok(batch.position.every(Number.isFinite));
    assert.ok(batch.index.every((n) => Number.isInteger(n) && n >= 0 && n < vertices));
    for (const tone of [LANE, WALK]) {
      const all = trianglesOf(batch, tone);
      assert.ok(all.length > 4, `Nothing in ${tone}`);
      for (const t of all) {
        // Not only its corners: no hill comes through, and nothing floats.
        for (const [x, y, z] of [...t, middle(t)]) {
          const over = (y - ground(x, z)) / RISE;
          assert.ok(over > 0.005 && over < 0.05, `${over.toFixed(3)} m above the ground`);
        }
        const [a, b, c] = t.map((p) => new T.Vector3(...p));
        assert.ok(b.sub(a).cross(c.sub(a)).y > 0, "It faces down");
        const [x, , z] = middle(t).map((n) => n * UNIT);
        for (const { box: b } of map.buildings)
          assert.ok(
            !(x > (b[0] + 0.2) * UNIT + 0.5 && x < (b[1] - 0.2) * UNIT - 0.5 &&
              z > (b[2] + 0.2) * UNIT + 0.5 && z < (b[3] - 0.2) * UNIT - 0.5),
            "In a building",
          );
        for (const street of [220, 480]) assert.ok(Math.abs(z - street) > 2.5, "On a street");
      }
    }
  });

  test(`kerbs are low, and open at streets and paths (${device})`, () => {
    const { batch } = build(estate(), compact);
    const all = trianglesOf(batch, KERB);
    assert.ok(all.length > 4, "No kerb");
    for (const t of all)
      for (const [x, y, z] of t) {
        const over = (y - ground(x, z)) / RISE;
        assert.ok(over > 0.005 && over < 0.16, `${over.toFixed(3)} m high`);
        for (const street of [220, 480]) assert.ok(Math.abs(z * UNIT - street) > 4.9, "Across a street");
      }
    // The path meets the lane at about 271, 323.
    const near = all.filter((t) => {
      const [x, , z] = middle(t).map((n) => n * UNIT);
      return Math.abs(x - 271.1) < 1 && Math.abs(z - 323) < 4;
    });
    assert.equal(near.length, 0, "A kerb across the path");
  });

  test(`planned car parks get stalls once the lots are painted (${device})`, () => {
    const map = estate([]);
    assert.equal(build(map, compact).courtyards.parks, 0);
    paint(map);
    const pads = plannedLots(map).filter(({ pad }) => pad);
    assert.ok(pads.length > 0, "No car park to test");
    const { batch, courtyards, vertices } = build(map, compact);
    assert.ok(courtyards.parks > 0, JSON.stringify(courtyards));
    assert.ok(vertices <= CAP[device]);
    // Whatever has the tone of the lines is a mark on one of the planned car parks.
    const marks = trianglesOf(batch, LINE).map(middle);
    assert.ok(marks.length > 0);
    for (const [x, , z] of marks)
      assert.ok(
        pads.some(({ pad: { outline: p } }) => {
          const xs = p.map((q) => q[0]),
            zs = p.map((q) => q[1]),
            m = 0.2 / UNIT;
          return x > Math.min(...xs) - m && x < Math.max(...xs) + m &&
            z > Math.min(...zs) - m && z < Math.max(...zs) + m;
        }),
        "A mark outside",
      );
  });

  test(`the same chunk comes out the same again (${device})`, () => {
    const map = estate();
    paint(map);
    const [a, b] = [build(map, compact), build(map, compact)];
    assert.deepEqual(a.batch.position, b.batch.position);
    assert.deepEqual(a.batch.index, b.batch.index);
  });
}

test("neighbouring chunks cut a lane at their border", () => {
  const map = estate(["service"]);
  map.roads[2] = road("service", 4, [[1400, 322], [1600, 326]]);
  const land = units([[1200, 100], [1800, 100], [1800, 900], [1200, 900]]);
  map.areas = [boxed({ kind: "residential", rings: [land] }, land)];
  const xs = [0, 10].map((x) =>
    trianglesOf(build(map, false, x).batch, LANE).flatMap((t) => t.map(([u]) => u)),
  );
  assert.ok(xs.every((list) => list.length > 0));
  assert.ok(Math.abs(Math.max(...xs[0]) - 10) < 1e-9);
  assert.ok(Math.abs(Math.min(...xs[1]) - 10) < 1e-9);
});

test("lanes and bridges away from homes stay as they are", () => {
  const map = estate();
  map.buildings = [];
  map.areas = [];
  const { lanes, paths } = build(map, false).courtyards;
  assert.deepEqual([lanes, paths], [0, 0]);
  const other = estate([]);
  other.roads.push(road("service", 4, [[185, 220], [185, 480]], true));
  assert.equal(build(other, false).courtyards.lanes, 0);
});

test("open stretches end before what is in the way", () => {
  const runs = openRuns(100, 2.5, (s) => s < 30 || s > 40);
  assert.equal(runs.length, 2);
  const [[a, b], [c, d]] = runs;
  assert.ok(a === 0 && b < 30 && b > 29.8 && c > 40 && c < 40.2 && d === 100);
  assert.deepEqual(openRuns(5, 2.5, () => false), []);
  assert.deepEqual(openRuns(0.4, 2.5, () => true), [[0, 0.4]]);
});
