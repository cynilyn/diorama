// The slopes around the bus stops of the town and the people who wait there.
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
const { MeshLambertMaterial } = await import("three");
// Somebody sits and somebody stands at the first stop, as a town may ask for in its places.js.
const { regulars } = await import("#town/places.js");
regulars.push([1, ["seated", "standing"]]);
const { regionGround, loadRegion } = await import("#engine/region.js");
const { createRegionalModels } = await import("#engine/regional-models.js");
const { addStreets, createStreetIndex, placeStop, STOP_FINISH_BUDGET, streetsIn } =
  await import("#engine/regional-streets.js");
const { ROAD_LIFT } = await import("#engine/road-paint.js");
const { RISE } = await import("#engine/sidewalk-profile.js");
const { CHUNK: [CW, CD] } = await import("#engine/chunk-size.js");
const { default: region } = await import("#town/region.json");
const { default: streets } = await import("#town/streets.json");

const METRES = 150,
  VERTICAL = 1.65 / METRES,
  SLAB = 0.0022, // units from the highest ground below a stop to its paving
  PAVEMENT = RISE * VERTICAL + ROAD_LIFT; // and to the top of a raised pavement
const [X0, X1, Z0, Z1] = region.bounds;

/** Counts like Prisms in region.js, for blocks of four corners. */
class Batch {
  position = [];
  normal = [];
  index = [];
  get count() {
    return this.position.length / 3;
  }
  push(x, y, z, nx, ny, nz) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    return this.count - 1;
  }
  add(p, foot, top) {
    p.forEach(([ax, az], i) => {
      const [bx, bz] = p[(i + 1) % p.length],
        l = Math.hypot(bx - ax, bz - az);
      const n = this.count;
      for (const [x, y, z] of [[ax, foot, az], [ax, top, az], [bx, top, bz], [bx, foot, bz]])
        this.push(x, y, z, (bz - az) / l, 0, (ax - bx) / l);
      this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    });
    const n = this.count;
    for (const [x, z] of p) this.push(x, top, z, 0, 1, 0);
    this.index.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  vertex = (i) => this.position.slice(i * 3, i * 3 + 3);
}

/** One stop of the town beside a straight street of its own, on the given ground. */
const node = streets.stops[0];
const chunkOf = ([x, z]) => ({
  x: X0 + Math.floor((x - X0) / CW) * CW,
  z: Z0 + Math.floor((z - Z0) / CD) * CD,
});
function besideStreet(ground, compact) {
  const [x, z] = node,
    map = {
      roads: [{ kind: "secondary", w: 12, p: [[x - 1, z + 0.055], [x + 1, z + 0.055]] }],
      buildings: [],
    };
  const chunk = chunkOf(node),
    batch = new Batch();
  const drawn = addStreets(batch, chunk, map, ground, compact);
  const index = createStreetIndex(map, ground);
  const placed = [];
  for (const [u, v] of streetsIn(chunk).stops) placed.push(placeStop(index, u, v, placed));
  const stop = placed[streetsIn(chunk).stops.indexOf(node)];
  return { batch, drawn, stop, road: z + 0.055 };
}

for (const [name, ground] of [
  ["level", () => 0],
  ["sloping", (x, z) => 0.03 * (x - node[0]) + 0.02 * (z - node[1])],
])
  test(`the pavement rises to a stop on ${name} ground`, () => {
    for (const compact of [false, true]) {
      const { batch, drawn, stop, road } = besideStreet(ground, compact);
      const { along, across } = stop.size;
      assert(drawn.finishVertices > 0);
      assert(drawn.waiting >= 1, "Nobody waits at the first stop");
      const local = ([x, , z]) => [
        ((x - stop.x) * stop.ex + (z - stop.z) * stop.ez) * METRES,
        ((x - stop.x) * stop.fx + (z - stop.z) * stop.fz) * METRES,
      ];
      const ends = new Set();
      let kerb = 0,
        slopes = 0;
      for (let i = 0; i < batch.index.length; i += 3) {
        const tri = batch.index.slice(i, i + 3),
          normal = batch.normal.slice(tri[0] * 3, tri[0] * 3 + 3);
        // Only slopes are neither upright nor level.
        if (normal[1] < 0.01 || normal[1] > 0.99999) continue;
        const points = tri.map(batch.vertex);
        if (points.some((p) => Math.hypot(...local(p)) > 12)) continue;
        slopes++;
        for (const p of points) {
          const [s, q] = local(p),
            height = p[1] - ground(p[0], p[2]);
          if (Math.abs(s) > along + 0.01) {
            assert(height < 1e-9, `The end of a ramp floats at ${height}`);
            assert(height > -0.01, `The end of a ramp is ${height} deep`);
            assert(Math.abs(s) <= along + 2.41, `A ramp is ${Math.abs(s) - along} m long`);
            ends.add(Math.sign(s));
          }
          if (q > across + 0.01) {
            kerb++;
            assert(height < 1e-9, `The kerb floats at ${height}`);
          }
          assert(Math.abs(p[2] - road) * METRES > 6, "A slope lies on the carriageway");
        }
      }
      assert(slopes >= 6, `${slopes} sloping triangles`);
      assert.equal(ends.size, 2, "A ramp is missing");
      assert(kerb > 0, "The kerb has no bevel");
      // Trees and forecourts keep off the ramps.
      for (const side of [1, -1]) {
        const s = (side * (along + 0.5)) / METRES;
        assert(drawn.covered(stop.x + stop.ex * s, stop.z + stop.ez * s));
      }
    }
  });

for (const [name, ground] of [
  ["level", () => 0],
  ["sloping", (x, z) => 0.03 * (x - node[0]) + 0.02 * (z - node[1])],
])
  test(`the slab stands a few centimetres out of the pavement on ${name} ground`, () => {
    for (const compact of [false, true]) {
      const { batch, stop } = besideStreet(ground, compact),
        { along, across } = stop.size;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, q]) => [
        stop.x + (stop.ex * s * along + stop.fx * q * across) / METRES,
        stop.z + (stop.ez * s * along + stop.fz * q * across) / METRES,
      ]);
      const highest = Math.max(...corners.map((p) => ground(...p)));
      for (const [x, z] of corners) {
        const tops = [];
        for (let i = 0; i < batch.count; i++) {
          const [px, y, pz] = batch.vertex(i);
          if (batch.normal[i * 3 + 1] === 1 && Math.hypot(px - x, pz - z) < 1e-9) tops.push(y);
        }
        assert(tops.length > 0, "The slab has no corner here");
        for (const y of tops) assert(Math.abs(y - highest - SLAB) < 1e-9, `${y - highest} high`);
      }
      const step = (SLAB - PAVEMENT) / VERTICAL;
      assert(step > 0.02 && step < 0.05, `A step of ${step} m`);
    }
  });

test("a stop without a street gets neither slopes nor people", () => {
  const drawn = addStreets(new Batch(), chunkOf(node), { roads: [], buildings: [] }, () => 0);
  assert.equal(drawn.finishVertices, 0);
  assert.equal(drawn.waiting, 0);
});

const map = loadRegion();
const { occupied } = createRegionalModels(regionGround, new MeshLambertMaterial());
const chunks = [];
for (let z = Z0; z < Z1 - 0.01; z += CD)
  for (let x = X0; x < X1 - 0.01; x += CW) {
    const roads = map.roads.filter(
      ({ box: b }) => b[0] < x + CW && b[1] > x && b[2] < z + CD && b[3] > z,
    );
    chunks.push({ x, z, roads });
  }

for (const device of ["desktop", "compact"])
  test(`the finish of every chunk is bounded, sound and sparse (${device})`, () => {
    const compact = device === "compact";
    let stops = 0,
      people = 0;
    for (const chunk of chunks) {
      const batch = new Batch();
      const drawn = addStreets(batch, chunk, map, regionGround, compact, occupied);
      const what = `Chunk at ${chunk.x}, ${chunk.z}`;
      assert(
        drawn.finishVertices <= STOP_FINISH_BUDGET[device],
        `${what} has ${drawn.finishVertices} vertices`,
      );
      assert(drawn.waiting <= (compact ? 2 : 6), `${what} has a crowd of ${drawn.waiting}`);
      assert(batch.position.every(Number.isFinite) && batch.normal.every(Number.isFinite));
      // Walls and slopes have to face the way they are lit, also on steep streets.
      // Level pieces are mostly road paint, which streets.test.js looks at.
      for (let i = 0; i < batch.index.length; i += 3) {
        if (batch.normal[batch.index[i] * 3 + 1] === 1) continue;
        const [a, b, c] = batch.index.slice(i, i + 3).map(batch.vertex);
        const [ux, uy, uz] = b.map((n, k) => n - a[k]),
          [vx, vy, vz] = c.map((n, k) => n - a[k]);
        const n = batch.index[i] * 3;
        const facing =
          (uy * vz - uz * vy) * batch.normal[n] +
          (uz * vx - ux * vz) * batch.normal[n + 1] +
          (ux * vy - uy * vx) * batch.normal[n + 2];
        if (!(facing > 0)) assert.fail(`${what}: triangle ${i / 3} is empty or faces away`);
      }
      if (streetsIn(chunk).stops.some(([, , id]) => id === node[2]))
        assert(drawn.waiting >= 1, "Nobody waits at the first stop");
      stops += drawn.stops;
      people += drawn.waiting;
    }
    assert.equal(stops, streets.stops.length);
    assert(people > 0 && people <= stops, `${people} people at ${stops} stops`);
  });

test("figures have the size of people and keep to the paving", () => {
  // Upright normals with a slant between the axes belong to the round parts only.
  const { batch, stop, drawn } = besideStreet(() => 0, false);
  const { ex, ez, fx, fz, size } = stop;
  const floor = SLAB;
  let highest = 0,
    lowest = Infinity,
    round = 0;
  for (let i = 0; i < batch.count; i++) {
    const [nx, ny, nz] = batch.normal.slice(i * 3, i * 3 + 3);
    const s = nx * ex + nz * ez,
      q = nx * fx + nz * fz;
    if (ny !== 0 || Math.abs(s) < 0.1 || Math.abs(q) < 0.1) continue;
    const [x, y, z] = batch.vertex(i),
      along = ((x - stop.x) * ex + (z - stop.z) * ez) * METRES,
      across = ((x - stop.x) * fx + (z - stop.z) * fz) * METRES;
    if (Math.hypot(along, across) > 12) continue;
    round++;
    highest = Math.max(highest, (y - floor) / VERTICAL);
    lowest = Math.min(lowest, y);
    assert(y >= floor - 1e-9, "Someone sinks into the paving");
    assert(Math.abs(along) < size.length / 2, `${along} m along the shelter`);
    // Clear of the glass behind and of the edge of the kerb.
    assert(Math.abs(across) < size.depth / 2, `${across} m across the shelter`);
  }
  assert(drawn.waiting > 0 && round > 0);
  assert(lowest < floor + 1e-9, "Someone floats above the paving");
  assert(highest > 1.6 && highest < 1.8, `${highest.toFixed(2)} m tall`);
});
