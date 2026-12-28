import test from "node:test";
import { PETAL } from "#engine/petals.js";
import assert from "node:assert/strict";
import { CLEAR, createGreens, createGuard, greenBudget } from "#engine/d-greens.js";
import { LAWN, NONE, PAVED } from "#engine/yard-cover.js";

const unit = 150,
  size = [12, 9.2];
const boxed = (o, p) => {
  const xs = p.map(([x]) => x), zs = p.map(([, z]) => z);
  return { ...o, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const road = (p, kind = "secondary", w = 12) => boxed({ kind, w, bridge: false, p }, p);
const square = (x, z, a) => [[x, z], [x + a, z], [x + a, z + a], [x, z + a]];
const lake = square(8, 6, 1.5),
  field = square(1, 6, 1.5);
const map = {
  roads: [road([[0, 4], [6, 4]]), road([[6, 4], [12, 4]]), road([[6, 4], [6, 9.2]], "minor", 6), road([[0, 2], [12, 2]], "path", 2)],
  streams: [boxed({ w: 6, p: [[3, 0], [3, 9.2]] }, [[3, 0], [3, 9.2]])],
  buildings: Array.from({ length: 80 }, (_, i) => {
    const p = square(0.4 + (i % 20) * 0.55, 4.4 + Math.floor(i / 20) * 0.4, 0.15);
    return boxed({ h: 9, type: 0, p }, p);
  }),
  areas: [boxed({ kind: "water", rings: [lake] }, lake), boxed({ kind: "farmland", rings: [field] }, field)],
};
const chunk = { x: 0, z: 0, seed: 1000, roads: map.roads };
const hill = (x, z) => 0.05 * Math.sin(x) + 0.03 * z;
const park = () => [0, 1],
  wood = () => [1, 0],
  bare = () => [0, 0],
  never = () => false;
const greens = (cover, compact = false, ground = hill, from = map) =>
  createGreens({ map: from, cover, ground, unit, size, compact });

class Batch {
  vertices = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind, span) {
    return this.vertices.push({ p: [x, y, z], n: [nx, ny, nz], c: [c.r, c.g, c.b], uv: [u, v], kind, span }) - 1;
  }
}
/** Distance to a polyline, measured apart from the module. */
const away = (p, x, z) =>
  Math.min(...p.slice(1).map(([c, d], i) => {
    const [a, b] = p[i], l = (c - a) ** 2 + (d - b) ** 2,
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l));
    return Math.hypot(x - a - t * (c - a), z - b - t * (d - b));
  }));
const within = ([[x0, z0], , [x1, z1]], x, z, r = 0) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;

function assertClear([x, z, r], low) {
  for (const { p, w, kind } of map.roads) {
    const clear = kind === "path" ? CLEAR.path : low ? CLEAR.low : CLEAR.tree;
    assert.ok(away(p, x, z) >= (w / 2 + clear) / unit - 1e-9, `${kind} at ${x}, ${z}`);
    if (!low) assert.ok(away(p, x, z) >= w / 2 / unit + r - 1e-9, "no crown over a lane");
  }
  assert.ok(Math.hypot(x - 6, z - 4) > (6 + (low ? CLEAR.lowNode : CLEAR.treeNode)) / unit, "junction");
  assert.ok(away(map.streams[0].p, x, z) > 5 / unit - 1e-9, "stream");
  assert.ok(!within(lake, x, z), "water");
  for (const { p } of map.buildings) assert.ok(!within(p, x, z, r * 0.7), "building");
}

test("trees and low plants keep off the mapped city, within their budgets", () => {
  for (const compact of [false, true])
    for (const cover of [park, wood, bare]) {
      const g = greens(cover, compact),
        most = greenBudget(compact),
        trees = g.trees(chunk, [], never);
      assert.ok(trees.length > 20 && trees.length <= most.near + most.woods, `${trees.length} trees`);
      assert.ok(g.trees(chunk, [], never, true).length <= most.far);
      const batch = new Batch(),
        { vertices, plants } = g.low(batch, chunk, trees, never);
      // On bare ground nothing low grows, not even around the trees of a street.
      if (cover === bare) assert.equal(plants.length, 0);
      else assert.ok(plants.length > 20 && vertices <= most.vertices, `${vertices} vertices`);
      assert.equal(vertices, batch.vertices.length);
      trees.forEach((t) => assertClear(t, false));
      plants.forEach((t) => assertClear(t, true));
    }
});

test("the same chunk grows the same plants", () => {
  const grow = () => {
    const g = greens(park), trees = g.trees(chunk, [], never), batch = new Batch();
    g.low(batch, chunk, trees, never);
    return { trees, batch };
  };
  assert.deepEqual(grow(), grow());
});

test("a park fills on every side, but only in the gaps", () => {
  const old = Array.from({ length: 100 }, (_, i) => [0.6 + (i % 10) * 1.1, 0.5 + Math.floor(i / 10) * 0.85, 0.05, 0.5]);
  const added = greens(park).trees(chunk, old, never);
  for (const [x, z, r] of added)
    for (const [a, b, c] of old) assert.ok(Math.hypot(x - a, z - b) >= (r + c) * 0.8 - 1e-9);
  for (const right of [0, 1])
    for (const front of [0, 1])
      assert.ok(added.filter(([x, z]) => x > 6 === !!right && z > 4.6 === !!front).length > 40);
});

test("bare land stays bare away from the streets", () => {
  const g = greens(bare), trees = g.trees(chunk, [], never);
  assert.ok(trees.every((t) => t[4] !== undefined), "street trees alone");
  assert.equal(trees.filter(([x, z]) => within(field, x, z)).length, 0, "none on fields");
  const empty = { ...chunk, roads: [] };
  assert.equal(g.trees(empty, [], never).length, 0);
  assert.equal(g.low(new Batch(), empty, [], never).vertices, 0);
});

test("thickets grow beside motorways, but not on fields, bridges or the way into a tunnel", () => {
  const along = (more) => {
    const motorway = { ...road([[0, 5], [12, 5]], "motorway", 15), ...more },
      own = { ...map, buildings: [], roads: [motorway] };
    return greens(bare, false, hill, own).trees({ ...chunk, roads: own.roads }, [], never)
      .map(([x, z, r]) => ({ x, z, r, gap: Math.abs(z - 5) * unit - 7.5 }));
  };
  const trees = along({});
  assert.ok(trees.length > 60 && trees.length <= greenBudget(false).near * 0.27, `${trees.length} trees`);
  for (const { gap, r, x, z } of trees) {
    assert.ok(gap >= r * unit && gap < 24, `${gap} m from the lanes`);
    assert.ok(!within(field, x, z));
  }
  // In thickets and not in rows: some hundred metres are full, others almost empty.
  const parts = Array.from({ length: 24 }, (_, i) => trees.filter(({ x }) => Math.floor(x * 2) === i).length);
  assert.ok(Math.max(...parts) >= 4 * Math.min(...parts), parts.join());
  assert.equal(along({ bridge: true }).length + along({ sunk: true }).length, 0);
});

test("clearings and steep ground stay free", () => {
  const g = greens(park), left = (x) => x < 6;
  const trees = g.trees(chunk, [], left);
  assert.ok(trees.length && trees.every(([x]) => x >= 6));
  assert.ok(g.low(new Batch(), chunk, trees, left).plants.every(([x]) => x >= 6));
  // A mountain is wooded up to where nothing holds on.
  const flat = greens(park, false, () => 0),
    mountain = greens(park, false, (x) => x * 1.9);
  assert.ok(mountain.trees(chunk, [], never).length > 0.8 * flat.trees(chunk, [], never).length);
  // Its crowns meet, as those of a real wood do from above.
  const open = { ...map, roads: [], areas: [], buildings: [], streams: [] };
  for (const [name, ground] of [["flat", () => 0], ["mountain", (x) => x * 1.9]]) {
    const trees = createGreens({ map: open, cover: wood, ground, unit, size: [3, 3], compact: false }).trees({ ...chunk, roads: [] }, [], never);
    let under = 0, all = 0;
    for (let x = 0.3; x < 2.7; x += 0.04)
      for (let z = 0.3; z < 2.7; z += 0.04, all++) if (trees.some(([a, b, r]) => Math.hypot(a - x, b - z) < 0.6 * r)) under++;
    assert.ok(under / all > 0.65, `${name}: ${Math.round((100 * under) / all)}% under crowns`);
  }
  const cliff = greens(park, false, (x) => x * 3);
  assert.equal(cliff.trees(chunk, [], never).length, 0);
  assert.equal(cliff.low(new Batch(), chunk, [], never).vertices, 0);
});

test("in the example, plants fit between its streets and buildings", async (t) => {
  const { loadRegion, regionGround } = await import("#engine/region.js");
  const real = loadRegion(),
    start = performance.now(),
    g = greens(park, false, regionGround, real);
  t.diagnostic(`guard ${Math.round(performance.now() - start)} ms`);
  for (const [x, z] of [[-6, -4.6], [6, 4.6]]) {
    const near = ({ box: b }) => b[0] < x + 12 && b[1] > x && b[2] < z + 9.2 && b[3] > z,
      part = { x, z, seed: 1234, roads: real.roads.filter(near) },
      from = performance.now(),
      trees = g.trees(part, [], never),
      { vertices, plants } = g.low(new Batch(), part, trees, never);
    t.diagnostic(`${trees.length} trees, ${plants.length} plants, ${vertices} vertices, ${Math.round(performance.now() - from)} ms`);
    assert.ok(trees.length > 100 && trees.length <= greenBudget(false).near + greenBudget(false).woods);
    assert.ok(plants.length > 100 && vertices <= greenBudget(false).vertices);
    for (const [u, v] of [...trees, ...plants])
      for (const { p, w } of part.roads) assert.ok(away(p, u, v) > w / 2 / unit, "off the lanes");
    // Even-odd rule, apart from the module's own.
    const houses = real.buildings.filter(near);
    for (const [u, v] of [...trees, ...plants])
      for (const { p, box: b } of houses) {
        if (u < b[0] || u > b[1] || v < b[2] || v > b[3]) continue;
        let odd = 0;
        p.forEach(([a, c], i) => {
          const [d, e] = p[(i + 1) % p.length];
          if (c > v !== e > v && u < a + ((v - c) * (d - a)) / (e - c)) odd ^= 1;
        });
        assert.equal(odd, 0, "outside every building");
      }
  }
});

test("yards get small trees and shrubs on their lawns, few on paving and none elsewhere", () => {
  // Lawn, paving and a car park side by side. The planting mask holds nothing here.
  const yard = (x) => (x < 4 ? LAWN : x < 8 ? PAVED : NONE),
    empty = { ...chunk, roads: [] };
  for (const compact of [false, true]) {
    const g = greens(bare, compact),
      trees = g.trees(empty, [], never, false, yard),
      on = (kind) => trees.filter(([x]) => yard(x) === kind).length;
    assert.ok(on(LAWN) > 15 && on(LAWN) > on(PAVED) * 1.5 && on(PAVED) > 0, `${on(LAWN)}, ${on(PAVED)}`);
    assert.equal(on(NONE), 0);
    assert.ok(trees.length <= greenBudget(compact).near * 0.7 + 1);
    trees.forEach((t) => assertClear(t, false));
    const { plants } = g.low(new Batch(), empty, trees, never, yard);
    assert.ok(plants.length > 20 && plants.every(([x]) => x < 4.05));
  }
});

test("no shrub, grass or flower roots in the flagstones, not even around a street tree", () => {
  // Paving in stripes of 15 m, so that a cluster which starts on a lawn would often reach over it.
  const yard = (x) => (Math.floor(x * 10) % 2 ? PAVED : LAWN),
    list = Array.from({ length: 60 }, (_, i) => [0.5 + (i % 12) * 0.9, 0.7 + Math.floor(i / 12) * 1.7, 0.03, 1, 1]),
    empty = { ...chunk, roads: [] };
  for (const compact of [false, true]) {
    const g = greens(bare, compact),
      grown = (cover) => g.low(new Batch(), empty, list, never, cover).plants;
    const all = grown(() => LAWN),
      some = grown(yard);
    assert.ok(all.some(([x]) => yard(x) === PAVED), "the same clusters would stand there");
    assert.ok(some.length > 20 && some.every(([x]) => yard(x) !== PAVED));
  }
});

test("trees line the footpaths through lawns, beside them and never over them", () => {
  const p = [[1, 1], [4, 1.2], [4.3, 1.5], [4.4, 5], [9, 5.2]],
    paths = { ...chunk, roads: [road(p, "path", 2)] },
    yard = (x) => (x < 7 ? LAWN : NONE);
  for (const compact of [false, true]) {
    const near = (list) => list.filter(([x, z, r]) => away(p, x, z) < r + 5 / unit).length,
      g = greens(bare, compact, hill, { ...map, roads: [...map.roads, ...paths.roads] }),
      trees = g.trees(paths, [], never, false, yard);
    // Without the path the same lawn has its loose groups alone.
    const loose = g.trees({ ...chunk, roads: [] }, [], never, false, yard);
    assert.ok(near(trees) > near(loose) * 1.2, `${near(trees)} beside the path, ${near(loose)} without it`);
    for (const [x, z, r] of trees) {
      assert.ok(x < 7.01);
      assert.ok(away(p, x, z) >= r + 1 / unit - 1e-9, "a crown over the path");
    }
  }
});

test("belts line the inside of fenced land, but not where the map cuts it or something else is kept", () => {
  // Slanted borders, but for the one at x = 1, where the map cuts the works in two.
  const works = [[1, 0.4], [10.5, 0.9], [10.2, 3.4], [1, 3.1]],
    from = { ...map, roads: [], streams: [], buildings: [], areas: [boxed({ kind: "industrial", rings: [works] }, works)] },
    empty = { ...chunk, roads: [] },
    rim = [...works.slice(1), works[0]];
  for (const compact of [false, true]) {
    const grow = (kept) => createGreens({ map: from, cover: bare, ground: hill, unit, size, compact, kept }).trees(empty, [], never),
      trees = grow();
    assert.ok(trees.length > 60, `${trees.length} trees`);
    for (const [x, z, r] of trees) {
      assert.ok(x > 1 && x < 10.5 && z > 0.4 && z < 3.4, "within the works");
      const d = Math.min(away(works.slice(0, 2), x, z), away(works.slice(1, 3), x, z), away(works.slice(2, 4), x, z));
      assert.ok(d < r + 2 / unit, `${d * unit} m from the fence`);
    }
    assert.ok(away([rim[2], rim[3]], ...trees.reduce((a, b) => (a[0] < b[0] ? a : b))) > 0.02, "none along the cut");
    const left = (x) => x < 5;
    const some = grow(left);
    assert.ok(some.length > 20 && some.every(([x]) => x >= 5), "land with a use of its own keeps it");
  }
});

test("thickets grow on wild land alone, off yards and kept ground", () => {
  const country = (x) => [0, 0, x < 8 ? 1 : 0],
    from = { ...map, roads: [], streams: [], buildings: [], areas: [] },
    empty = { ...chunk, roads: [] },
    yard = (x, z) => (z < 2 ? PAVED + 7 : NONE), // built, but neither lawn nor paving
    kept = (x, z) => z > 7;
  for (const compact of [false, true]) {
    const g = createGreens({ map: from, cover: country, ground: hill, unit, size, compact, kept }),
      trees = g.trees(empty, [], never, false, yard);
    assert.ok(trees.length > (compact ? 40 : 400) && trees.length <= greenBudget(compact).wild, `${trees.length} trees`);
    const { plants } = g.low(new Batch(), empty, [], never, yard);
    assert.ok(plants.length > 20);
    for (const [x, z] of trees) assert.ok(x < 8 && z >= 2 && z <= 7, `${x}, ${z}`);
    for (const [x, z] of plants) assert.ok(x < 8.1 && z > 1.9 && z < 7.1, `${x}, ${z}`);
    // They stand together, with meadows in between.
    const cells = new Array(160).fill(0);
    for (const [x, z] of trees) cells[Math.floor(x * 2) * 10 + Math.floor(z * 2) - 4]++;
    const dense = cells.sort((a, b) => b - a).slice(0, 40).reduce((a, b) => a + b);
    assert.ok(dense > trees.length * 0.34, `${dense} of ${trees.length} trees on a quarter of the land`);
  }
  // Far away, and without such land, there are none.
  const none = createGreens({ map: from, cover: bare, ground: hill, unit, size, compact: false });
  assert.equal(none.trees(empty, [], never).length, 0);
});

test("woods fill up on their own budget", () => {
  const forest = greens(wood).trees(chunk, [], never),
    { near, woods } = greenBudget(false);
  assert.ok(forest.length > woods * 0.7 && forest.length <= near + woods, `${forest.length} trees`);
});

test("the crowns of a wood nearly meet, on phones as well", () => {
  const none = { roads: [], streams: [], buildings: [], areas: [] },
    [W, D] = size;
  for (const compact of [false, true]) {
    // As many as region.js scatters itself, and the trees that fill the gaps between them.
    let seed = 7;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
      first = Array.from({ length: Math.round(W * D * 46) }, () =>
        [rand() * W, rand() * D, compact ? 0.069 + rand() * 0.056 : 0.055 + rand() * 0.045, rand()]),
      all = [...first, ...greens(wood, compact, hill, none).trees({ ...chunk, roads: [] }, first, never)];
    let open = 0;
    for (let i = 0; i < 2000; i++) {
      const x = 1 + rand() * (W - 2), z = 1 + rand() * (D - 2);
      if (!all.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < r * r)) open++;
    }
    assert.ok(open / 2000 < 0.13, `${open / 20} % of the floor lies open, ${all.length} trees`);
  }
});

test("the banks of a stream get the plants that are painted there, and leave room for others", () => {
  const banks = Array.from({ length: 4000 }, (_, i) => [0.2 + (i % 100) * 0.115, 7.2 + Math.floor(i / 100) * 0.045, 0.012, i % 3]),
    empty = { ...chunk, roads: [] };
  for (const compact of [false, true]) {
    const most = greenBudget(compact).vertices,
      g = greens(bare, compact),
      few = g.low(new Batch(), empty, [], never, null, banks.slice(0, 30)),
      many = g.low(new Batch(), empty, [], never, null, banks);
    assert.ok(few.plants.length > 10 && many.plants.length > few.plants.length);
    assert.ok(many.vertices < most * 0.36, `${many.vertices} of ${most}`);
    // riverbanks.js keeps them off the streets. They stand on the slope down to the water, but not in it.
    const wet = greens(bare, compact, (x) => x * 1.6).low(new Batch(), empty, [], never, null, banks.slice(0, 30));
    assert.ok(wet.plants.length > 10, "reeds on a slope");
    for (const [x, z, r] of many.plants) assert.ok(!within(lake, x, z, r * 0.4), "in the lake");
  }
});

test("open country gets the shrubs that are painted there, and leaves room for others", () => {
  const weeds = Array.from({ length: 8000 }, (_, i) => [0.2 + (i % 100) * 0.115, 7.2 + Math.floor(i / 100) * 0.02, 0.008]),
    empty = { ...chunk, roads: [] };
  for (const compact of [false, true]) {
    const most = greenBudget(compact).shrubs,
      g = greens(bare, compact),
      few = g.low(new Batch(), empty, [], never, null, [], [], weeds.slice(0, 30)),
      many = g.low(new Batch(), empty, [], never, null, [], [], weeds);
    assert.ok(few.shrubs.length > 10 && many.shrubs.length > few.shrubs.length);
    assert.ok(many.shrubs.length <= most * 0.3 + 1, `${many.shrubs.length} of ${most}`);
    many.plants.forEach((t) => assertClear(t, true));
  }
});

test("shrubs line parts of the rims of beds, however much rim there is", () => {
  const empty = { ...chunk, roads: [] },
    // With the lawn on the left, as planBeds() leads them.
    ring = (x, z, a) => Float32Array.from([[x, z], [x, z + a], [x + a, z + a], [x + a, z]].flat()),
    few = [ring(1, 7.9, 0.3)],
    // Dense rows of narrow beds, far more than there are shrubs for.
    many = Array.from({ length: 600 }, (_, i) => ring(0.1 + (i % 30) * 0.39, 0.1 + Math.floor(i / 30) * 0.45, 0.3));
  const on = (beds, more = 0) => (x, z) =>
    beds.some((r) => x > r[0] - more && x < r[4] + more && z > r[1] - more && z < r[5] + more) ? LAWN : NONE;
  for (const compact of [false, true]) {
    const most = greenBudget(compact).shrubs;
    for (const beds of [few, many]) {
      const { shrubs } = greens(bare, compact, () => 0).low(new Batch(), empty, [], never, on(beds), [], beds);
      assert.ok(shrubs.length > 5 && shrubs.length <= most, `${shrubs.length} shrubs`);
      // A cluster may spill over the edge of its bed by a shrub or two.
      for (const [x, , z] of shrubs) assert.equal(on(beds, 0.05)(x, z), LAWN, "beside the bed");
      const inside = shrubs.filter(([x, , z]) => on(beds)(x, z) === LAWN).length;
      assert.ok(inside > shrubs.length * 0.8, `${inside} of ${shrubs.length} in the beds`);
      if (beds === few) continue;
      const west = shrubs.filter(([x]) => x < 6).length / shrubs.length;
      assert.ok(west > 0.3 && west < 0.7, `${west} of them in the west`);
    }
  }
});

test("nothing grows on a pitch, not even the hedge of a bed that runs across it", () => {
  const pitch = square(4, 7, 1),
    from = { ...map, areas: [...map.areas, boxed({ kind: "pitch", rings: [pitch] }, pitch)] },
    empty = { ...chunk, roads: [] },
    across = [Float32Array.from([3.5, 7.4, 5.5, 7.4, 5.5, 7.7, 3.5, 7.7])],
    grow = (map) => greens(park, false, () => 0, map).low(new Batch(), empty, [], never, () => LAWN, [], across).shrubs;
  const on = (list) => list.filter(([x, , z]) => within(pitch, x, z)).length;
  assert.ok(on(grow(map)) > 10, "the bed has a hedge there");
  assert.equal(on(grow(from)), 0);
  const { barren } = greens(park, false, hill, from);
  assert.ok(barren(4.5, 7.5, 0.01) && barren(3.995, 7.5, 0.05) && !barren(3.9, 7.5, 0.05) && barren(9, 7, 0.01));
  assert.ok(!barren(1.5, 6.5, 0.01), "a field is no such ground");
  const [land] = from.areas.filter(({ kind }) => kind === "farmland"),
    rails = createGuard({ ...from, railways: new Set([land]) }, unit);
  assert.ok(rails.barren(1.5, 6.5, 0.01) && !rails(1.5, 6.5, 0.01), "nothing grows on the land of a railway");
  // A running track, mapped as a ring around its field.
  const ring = { ...boxed({ kind: "pitch" }, field), rings: [field, square(1.3, 6.3, 0.9)] },
    track = createGuard({ ...map, areas: [ring] }, unit);
  assert.ok(track.barren(1.75, 6.75, 0.01) && !track(1.75, 6.75, 0.01), "nor inside a track");
});

test("no crown reaches over a court or a playground, though it may over the edge of water", () => {
  for (const [kind, near] of [["pitch", false], ["playground", false], ["water", true]]) {
    const guard = createGuard({ roads: [], streams: [], buildings: [], areas: [boxed({ kind, rings: [field] }, field)] }, unit),
      r = 6 / unit, // a crown of 12 m
      beside = (metres) => [1 - metres / unit, 6.7, r];
    assert.equal(guard(...beside(5.5)), near, kind);
    assert.equal(guard.barren(...beside(5.5)), !near, kind);
    assert.ok(guard(...beside(6.6)) && !guard.barren(...beside(6.6)), kind);
  }
});

test("a guard knows junctions from bends", () => {
  const bend = createGuard({ roads: [road([[0, 0], [1, 0], [1, 1]])], areas: [], streams: [], buildings: [] }, unit);
  const fork = createGuard({ roads: [road([[0, 0], [1, 0], [1, 1]]), road([[1, 0], [2, 0]])], areas: [], streams: [], buildings: [] }, unit);
  const at = [1 - 0.075, 0.075, 0.02];
  assert.ok(bend(...at) && !fork(...at));
});

test("the island between crossing carriageways belongs to the junction, the corners do not", () => {
  const pair = (at, turned) => {
    const p = [[-1, at], [-0.06, at], [0.06, at], [1, at]].map(([u, v]) => (turned ? [v, u] : [u, v]));
    return road(p, "secondary", 8);
  };
  const { junction } = createGuard({ roads: [pair(-0.06), pair(0.06), pair(-0.06, true), pair(0.06, true)], areas: [], streams: [], buildings: [] }, unit);
  assert.ok(junction(0, 0), "the island");
  assert.ok(junction(0.06, 0), "a lane");
  for (const [x, z] of [[0.16, 0.16], [0, 0.3], [-0.5, 0]]) assert.ok(!junction(x, z), `${x}, ${z}`);
});

test("low plants are sound geometry that faces up or out", () => {
  const batch = new Batch();
  greens(park, false, () => 0).low(batch, chunk, [], never);
  for (const { p, n, c, kind } of batch.vertices) {
    assert.ok([...p, ...n].every(Number.isFinite) && Math.abs(Math.hypot(...n) - 1) < 0.01);
    assert.ok(c.every((k) => k >= 0 && k <= 1), "bytes would wrap");
    assert.ok(p[1] > -0.002 && p[1] < 0.03 && (kind === -1 || kind === PETAL));
  }
  const { index, vertices } = batch;
  let down = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3).map((k) => vertices[k]);
    const u = b.p.map((k, j) => k - a.p[j]), v = c.p.map((k, j) => k - a.p[j]);
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const mean = [0, 1, 2].map((j) => a.n[j] + b.n[j] + c.n[j]);
    if (face.reduce((sum, k, j) => sum + k * mean[j], 0) < 0) down++;
  }
  // Only the back faces of the blades, one for each of their front faces.
  assert.ok(down > 0 && down < index.length / 3 / 2, `${down} of ${index.length / 3}`);
});

test("a meadow of an old European town is open grass, and nothing else changes with it", () => {
  const plain = { ...map, roads: [], streams: [], buildings: [], areas: [] },
    empty = { ...chunk, roads: [] },
    of = (cover, meadows) => {
      const g = createGreens({ map: plain, cover, ground: () => 0, unit, size, compact: false, meadows }),
        trees = g.trees(empty, [], never),
        { plants, shrubs } = g.low(new Batch(), empty, [], never);
      return { trees: trees.length, shrubs: shrubs.length, plants: plants.length };
    };
  const grass = (x) => (x < 3 ? [0, 0.6, 0] : [0, 0, 0]), // little enough for the budget
    [usual, open] = [false, true].map((meadows) => of(grass, meadows));
  assert.ok(open.shrubs < usual.shrubs * 0.2 && open.shrubs > 0, `${open.shrubs} of ${usual.shrubs}`);
  assert.ok(open.trees < usual.trees * 0.35 && open.trees > 0, `${open.trees} of ${usual.trees}`);
  assert.ok(open.plants - open.shrubs > 200, "tufts and flowers stay");
  for (const cover of [park, wood, () => [0, 0.2, 0]]) assert.deepEqual(of(cover, true), of(cover, false));
});

test("the parks and school grounds of a Korean town are mown, with trees and bushes in groups", () => {
  const plain = { ...map, roads: [], streams: [], buildings: [], areas: [] },
    empty = { ...chunk, roads: [] },
    yard = (x) => (x < 0.5 ? LAWN : NONE), // little enough for the budget
    of = (cover, schools, ground) => {
      const g = createGreens({ map: plain, cover, ground: () => 0, unit, size, compact: false, schools }),
        trees = g.trees(empty, [], never, false, ground),
        { plants, shrubs } = g.low(new Batch(), empty, [], never, ground);
      return { trees: trees.length, shrubs: shrubs.length, plants: plants.length };
    },
    [wild, park] = [null, () => false].map((schools) => of((x) => (x < 1.5 ? [0, 1, 0] : [0, 0, 0]), schools));
  assert.ok(park.shrubs < wild.shrubs * 0.45 && park.shrubs > 50, `${park.shrubs} of ${wild.shrubs} bushes in a park`);
  assert.ok(park.trees > wild.trees * 0.5 && park.trees < wild.trees, `${park.trees} of ${wild.trees} trees in a park`);
  const bare = () => [0, 0, 0],
    [house, school] = [() => false, () => true].map((schools) => of(bare, schools, yard));
  assert.ok(school.shrubs < house.shrubs * 0.5, `${school.shrubs} of ${house.shrubs} bushes at a school`);
  assert.ok(school.trees < house.trees * 0.6 && school.trees > 10, `${school.trees} of ${house.trees} trees at a school`);
  // Lawns behind houses, woods and open grass are none of it.
  assert.deepEqual(house, of(bare, null, yard));
  for (const cover of [wood, () => [0, 0.55, 0]]) assert.deepEqual(of(cover, () => false), of(cover, null));
});
