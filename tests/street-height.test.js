// Street furniture of the town stands on the raised pavements.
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
const { addStreets, createFooting, createStreetIndex, footing, placeStop, streetsIn } =
  await import("#engine/regional-streets.js");
const { regionGround, loadRegion } = await import("#engine/region.js");
const { indexStreets } = await import("#engine/walk-paving.js");
const { makeWalkwayHeight } = await import("#engine/sidewalk-profile.js");
const { CHUNK: [CW, CD] } = await import("#engine/chunk-size.js");
const { default: region } = await import("#town/region.json");
const { default: streets } = await import("#town/streets.json");

const METRES = 150,
  VERTICAL = 1.65 / METRES,
  KERB = 0.15 * VERTICAL;
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-7, `${what}: ${a} instead of ${b}`);

const slope = (x, z) => 0.01 * x + 0.02 * z;
/** One street along x through 0, 0. */
const street = (extra = {}, ground = slope) =>
  createStreetIndex(
    { roads: [{ kind: "secondary", w: 12, p: [[-2, 0], [2, 0]], ...extra }], buildings: [] },
    ground,
  );
const lift = (index, metres, crossings = []) => {
  const z = metres / METRES;
  return footing(index, slope, crossings, 0.1, z) - slope(0.1, z);
};

test("a post stands on the pavement, and on the ground elsewhere", () => {
  const index = street();
  for (const side of [1, -1]) near(lift(index, side * 7.2), KERB, "On the pavement");
  near(lift(index, 0), 0, "On the carriageway");
  near(lift(index, 12), 0, "Beside the pavement");
  near(lift(index, 60), 0, "Far from any street");
});

test("streets without a pavement raise nothing", () => {
  for (const kind of ["motorway", "service", "rail"])
    near(lift(street({ kind }), 7.2), 0, kind);
  near(lift(street({ bridge: true }), 7.2), 0, "A deck");
  // Too short for a deck of its own, but still a bridge.
  const short = { bridge: true, p: [[0.07, 0], [0.13, 0]] };
  near(lift(street(short), 7.2), 0, "A short bridge");
});

test("a crossing never raises a post above the kerb", () => {
  const h = lift(street(), 7.2, [[0.1, 0]]);
  assert.ok(h >= -1e-9 && h <= KERB + 1e-9, `${h}`);
});

/** Records what addStreets() draws. */
class Batch {
  position = [];
  index = [];
  blocks = [];
  painted = new Set(); // vertices of crossings and stop lines: level, and dimly lit
  push(x, y, z, nx, ny, nz, tone, u, v, kind) {
    const n = this.position.push(x, y, z) / 3 - 1;
    if (ny === 1 && kind === -4) this.painted.add(n);
    return n;
  }
  /** Triangles of the paint, as three points each. */
  paint() {
    const found = [];
    for (let i = 0; i < this.index.length; i += 3)
      if (this.painted.has(this.index[i]))
        found.push(this.index.slice(i, i + 3).map((n) => this.position.slice(n * 3, n * 3 + 3)));
    return found;
  }
  add(p, foot, top) {
    this.blocks.push({ p, foot, top });
    for (let i = 0; i < 20; i++) this.push(p[0][0], foot, p[0][1]);
  }
}
const [X0, , Z0] = region.bounds;
const node = streets.stops[0];
const chunk = {
  x: X0 + Math.floor((node[0] - X0) / CW) * CW,
  z: Z0 + Math.floor((node[1] - Z0) / CD) * CD,
};
const z = node[1] + 0.055;
const map = {
  roads: [{ kind: "secondary", w: 12, p: [[chunk.x - 1, z], [chunk.x + CW + 1, z]] }],
  buildings: [],
};
const own = { ...chunk, roads: map.roads };
const ground = (u, v) => 0.01 * (u - node[0]) + 0.01 * (v - node[1]);
/** The blocks whose footprint is centred on a point. */
const blocksAt = (batch, x, z) =>
  batch.blocks.filter(({ p }) => {
    const u = p.reduce((sum, q) => sum + q[0], 0) / 4,
      v = p.reduce((sum, q) => sum + q[1], 0) / 4;
    return Math.hypot(u - x, v - z) < 1e-7;
  });

for (const compact of [false, true]) {
  const device = compact ? "phones" : "desktop";

  test(`lamps and traffic lights keep their full height above the pavement (${device})`, () => {
    const batch = new Batch(),
      drawn = addStreets(batch, own, map, ground, compact),
      index = createStreetIndex(map, ground);
    const lamps = drawn.posts.slice(0, drawn.lamps),
      lights = drawn.posts.slice(drawn.lamps, drawn.lamps + drawn.lights);
    assert.ok(lamps.length > 0, "No lamp to look at");
    let raised = 0;
    for (const [posts, tall] of [[lamps, 8 + 1.5], [lights, 6.7]])
      for (const post of posts) {
        const base = footing(index, ground, streets.crossings, post.x, post.z);
        if (base > ground(post.x, post.z) + KERB / 2) raised++;
        const parts = blocksAt(batch, post.x, post.z);
        const top = Math.max(...parts.map((o) => o.top));
        assert.ok(top >= base + tall * VERTICAL - 1e-7, "A post sinks into the pavement");
        for (const { foot } of parts) assert.ok(foot < ground(post.x, post.z), "A post floats");
        near(post.y, ground(post.x, post.z), "The obstacle of a walker moved");
      }
    assert.ok(raised > 0, "Nothing stands on a raised pavement");
  });

  test(`the slab of a stop rises out of the pavement (${device})`, () => {
    const batch = new Batch();
    addStreets(batch, own, map, ground, compact);
    const index = createStreetIndex(map, ground),
      placed = [];
    for (const [u, v] of streetsIn(chunk).stops) placed.push(placeStop(index, u, v, placed));
    const stop = placed[streetsIn(chunk).stops.indexOf(node)];
    // The slab reaches deepest of all that is centred on the stop.
    const [slab] = blocksAt(batch, stop.x, stop.z).sort((a, b) => a.foot - b.foot);
    const { along, across } = stop.size;
    for (const s of [-1, 0, 1])
      for (const q of [-1, 0, 1]) {
        const u = stop.x + (stop.ex * s * along + stop.fx * q * across) / METRES,
          v = stop.z + (stop.ez * s * along + stop.fz * q * across) / METRES;
        assert.ok(slab.top > footing(index, ground, [], u, v), "The pavement covers a stop");
        assert.ok(slab.foot < ground(u, v), "A stop floats");
      }
  });
}

/* ---------- Paint of crossings and stop lines ---------- */

const PAINT = 0.0007, // units above the road, and above a deck
  DECK_PAINT = 0.002;
const mix = (weights, points) =>
  [0, 1, 2].map((k) => weights.reduce((sum, w, i) => sum + w * points[i][k], 0));
const N = 6;
const spots = [];
for (let i = 0; i <= N; i++)
  for (let j = 0; j <= N - i; j++) spots.push([i / N, j / N, (N - i - j) / N]);
/** Least and most height of a triangle above a level, all over it. */
function gaps(triangle, level) {
  let low = Infinity,
    high = -Infinity;
  for (const weights of spots) {
    const [x, y, z] = mix(weights, triangle),
      gap = y - level(x, z);
    low = Math.min(low, gap);
    high = Math.max(high, gap);
  }
  return [low, high];
}
const chunkOf = ([x, z]) => ({
  x: X0 + Math.floor((x - X0) / CW) * CW,
  z: Z0 + Math.floor((z - Z0) / CD) * CD,
});
/** A crossing in the middle of a chunk. */
const crossingNode = streets.crossings.find((q) => {
  const c = chunkOf(q);
  return q[0] > c.x + 0.2 && q[0] < c.x + CW - 0.2 && q[1] > c.z + 0.2 && q[1] < c.z + CD - 0.2;
});
const [U, V] = crossingNode;
/** The paint of that crossing on a street of its own. */
function paintOn(road, ground, compact) {
  const roads = [{ kind: "secondary", w: 12, ...road }],
    own = { roads, buildings: [] },
    batch = new Batch();
  addStreets(batch, { ...chunkOf(crossingNode), roads }, own, ground, compact);
  const paint = batch.paint().filter((t) => t.every(([x, , z]) => Math.hypot(x - U, z - V) < 0.13));
  assert.ok(paint.length > 8, `${paint.length} triangles`);
  return { paint, index: createStreetIndex(own, ground) };
}

for (const compact of [false, true]) {
  const device = compact ? "phones" : "desktop";

  test(`tactile paving lies on a raised pavement, bars on the road (${device})`, () => {
    // The street passes too far from the node for its kerb to come down.
    const z = V + 10 / METRES,
      ground = (x, y) => 0.01 * (x - U) + 0.02 * (y - V);
    const { paint, index } = paintOn({ p: [[U - 2, z], [U + 2, z]] }, ground, compact);
    const level = (x, y) => footing(index, ground, streets.crossings, x, y);
    let raised = 0;
    for (const triangle of paint) {
      const [low, high] = gaps(triangle, level);
      assert.ok(low > PAINT - 1e-4, `Only ${low} above the pavement`);
      assert.ok(high < PAINT + KERB / 3, `Floats at ${high}`);
      if (triangle.every(([x, y, t]) => y - ground(x, t) > KERB)) raised++;
    }
    assert.ok(raised >= 2, "No tactile paving on a full kerb");
  });

  test(`paint follows the bends of a deck (${device})`, () => {
    // One of its joints lies below the crossing.
    const p = [-0.3, -0.1, 0.004, 0.15, 0.3].map((x) => [U + x, V]);
    const { paint, index } = paintOn({ bridge: true, p }, () => 0, compact);
    const { seg } = index.pick(U, V, 5, (_, d) => d);
    assert.ok(seg.deck);
    for (const triangle of paint) {
      const [low, high] = gaps(triangle, (x, z) => index.deckAt(seg, x, z));
      assert.ok(low > DECK_PAINT - 2e-4, `Only ${low} above the deck`);
      assert.ok(high < DECK_PAINT + 0.0012, `Floats at ${high}`);
    }
  });
}

const real = loadRegion(),
  realIndex = createStreetIndex(real, regionGround);
const chunks = [];
for (let z = Z0; z < region.bounds[3] - 0.01; z += CD)
  for (let x = X0; x < region.bounds[1] - 0.01; x += CW)
    chunks.push({
      x, z,
      roads: real.roads.filter(
        ({ box: b }) => b[0] < x + CW && b[1] > x && b[2] < z + CD && b[3] > z,
      ),
    });

for (const compact of [false, true])
  test(`paint is snug on every street of the town (${compact ? "phones" : "desktop"})`, (t) => {
    let count = 0,
      least = Infinity,
      most = 0,
      loose = 0;
    for (const chunk of chunks) {
      const batch = new Batch();
      addStreets(batch, chunk, real, regionGround, compact);
      for (const triangle of batch.paint()) {
        const [x, , z] = mix([1 / 3, 1 / 3, 1 / 3], triangle);
        if (realIndex.near(x, z, 20).some(({ seg }) => seg.deck)) continue;
        const [low, high] = gaps(triangle, regionGround);
        count++;
        least = Math.min(least, low);
        most = Math.max(most, high);
        if (high > 0.0011) loose++;
      }
    }
    t.diagnostic(`${count} triangles, ${least} to ${most}, ${loose} above 0.0011`);
    assert.ok(count > 200);
    // Driveways lie at 0.00055.
    // The ground of a town bends every 4 m, and paint is cut only a few times.
    assert.ok(least > PAINT - 5e-5, `Only ${least} above the ground`);
    // Only where the budget leaves nothing for a cut, on the sharpest bends of the terrain.
    assert.ok(most < 0.004, `Floats at ${most}`);
    assert.ok(loose < count * 0.02, `${loose} of ${count} are loose`);
  });

test("no stop of the town is buried where the terrain bends below it, and none floats", () => {
  const SLAB = 0.0022;
  let count = 0;
  for (const chunk of chunks) {
    const { stops } = streetsIn(chunk);
    if (!stops.length) continue;
    const batch = new Batch(),
      placed = [];
    addStreets(batch, chunk, real, regionGround, true);
    for (const [u, v] of stops) placed.push(placeStop(realIndex, u, v, placed));
    for (const stop of placed) {
      if (stop.seg) continue; // on a deck
      const [slab] = blocksAt(batch, stop.x, stop.z).sort((a, b) => a.foot - b.foot);
      const { along, across } = stop.size;
      for (let s = -1; s <= 1; s += 0.125)
        for (let q = -1; q <= 1; q += 0.25) {
          const y = regionGround(
            stop.x + (stop.ex * s * along + stop.fx * q * across) / METRES,
            stop.z + (stop.ez * s * along + stop.fz * q * across) / METRES,
          );
          assert.ok(slab.top - y > SLAB - 1e-6, `Only ${slab.top - y} above the ground`);
          assert.ok(slab.foot < y, "A stop floats");
        }
      count++;
    }
  }
  assert.ok(count > 0, "No stop to look at");
});

/* ---------- One profile for a chunk ---------- */

test("posts stand as high as someone who walks, and both chunks at a border agree", (t) => {
  const around = indexStreets(real, regionGround),
    reach = 100 / METRES;
  const footingOf = ({ x, z }) =>
    createFooting(realIndex, regionGround, streets.crossings, [
      x - reach, x + CW + reach, z - reach, z + CD + reach,
    ]);
  // The busiest chunk with a neighbour on its right.
  const [busy] = chunks
    .map((chunk, i) => ({ i, count: streetsIn(chunk).crossings.length }))
    .filter(({ i }) => chunks[i + 1]?.z === chunks[i].z)
    .sort((a, b) => b.count - a.count);
  const [left, right] = [chunks[busy.i], chunks[busy.i + 1]],
    start = performance.now(),
    [inLeft, inRight] = [left, right].map(footingOf);
  t.diagnostic(`${((performance.now() - start) / 2).toFixed(1)} ms for the profile of a chunk`);
  let raised = 0;
  for (let k = 0; k < CD * METRES; k++) {
    const z = left.z + k / METRES,
      walk = makeWalkwayHeight(around(right.x * METRES, z * METRES, 90), streets.crossings);
    for (const aside of [-30, 0, 30]) {
      const x = right.x + aside / METRES,
        level = inLeft(x, z);
      near(inRight(x, z), level, "The chunks differ");
      near(level, regionGround(x, z) + walk(x, z) * VERTICAL, "A walker stands elsewhere");
      if (level > regionGround(x, z) + KERB / 2) raised++;
    }
  }
  assert.ok(raised > 5, `${raised} places on a pavement`);
});

test("the crossings of the map are looked through a few times for a chunk, not for each post", () => {
  const list = streets.crossings,
    chunk = chunks.reduce((a, b) =>
      streetsIn(b).signals.length > streetsIn(a).signals.length ? b : a,
    );
  let passes = 0;
  for (const name of ["filter", "some"])
    list[name] = function (...args) {
      passes++;
      return Array.prototype[name].apply(this, args);
    };
  try {
    const drawn = addStreets(new Batch(), chunk, real, regionGround);
    assert.ok(drawn.lamps + drawn.lights > 5);
  } finally {
    delete list.filter;
    delete list.some;
  }
  assert.ok(passes > 0 && passes <= 6, `${passes} passes`);
});

test("nothing is built on tactile paving", () => {
  const roads = [{ kind: "secondary", w: 12, p: [[U - 2, V], [U + 2, V]] }];
  const { covered } = addStreets(
    new Batch(), { ...chunkOf(crossingNode), roads }, { roads, buildings: [] }, () => 0,
  );
  for (const side of [1, -1]) {
    const beside = (metres) => [U, V + (side * metres) / METRES];
    assert.ok(covered(...beside(6.8)), "Tactile paving is free");
    assert.ok(covered(...beside(8), 1.1 / METRES));
    // Crowns of trees may still reach over it.
    assert.ok(!covered(...beside(9), 0.05));
  }
});
