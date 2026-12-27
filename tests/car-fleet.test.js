// Parked cars on small maps, and the shape of all cars.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

const context = new Proxy({}, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
const {
  CAR, carCover, carMaterial, carParks, carShape, fleetMesh, PARKED_LIMIT, paintOf, placeParked, spotGrid,
} = await import("#engine/car-fleet.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { carOf } = await import("#engine/lane-life.js");

const METRES = 150,
  SIZE = [12, 9.2];
// Far from every place of the example town.
const [X, Z] = [200, 200];
const chunk = { x: X - 6, z: Z - 4.6 };
const at = (x, z) => [X + x / METRES, Z + z / METRES];
const metres = ({ x, z }) => [(x - X) * METRES, (z - Z) * METRES];
const road = (points, more) => ({ kind: "minor", w: 6, bridge: false, p: points.map((q) => at(...q)), ...more });
/** Marks two stalls apart from x0 to x1, with bays from z to z + 5. */
const row = (x0, x1, z) =>
  Array.from({ length: Math.floor((x1 - x0) / 5) + 1 }, (_, i) => [at(x0 + 5 * i, z), at(x0 + 5 * i, z + 5)]);
function place({ marks = [], drives = [], roads = [], buildings = [], blocked = () => false, crossings, ground = () => 0, compact } = {}) {
  const index = createStreetIndex({ roads, buildings }, ground);
  const parks = marks.length ? [{ marks, drives }] : [];
  return placeParked(index, { ...chunk, roads }, SIZE, { parks, ground, blocked, crossings }, compact);
}

test("cars stand in the painted bays, one in each, and leave some of them free", () => {
  const marks = [...row(0, 200, 0), ...row(0, 200, 11)],
    cars = place({ marks });
  assert.ok(cars.length > 25 && cars.length < 145, `${cars.length} of 160 bays`);
  const bays = new Set();
  for (const o of cars) {
    const [x, z] = metres(o),
      stall = (x / 2.5) % 1;
    assert.ok(Math.abs(stall - 0.5) < 1e-6, `${x} is between two bays`);
    assert.ok([2.5, 13.5].some((v) => Math.abs(z - v) < 1e-6), `${z} is out of the rows`);
    assert.ok(Math.abs(o.ux) < 1e-9 && Math.abs(Math.abs(o.uz) - 1) < 1e-9);
    bays.add(`${x.toFixed(1)} ${z.toFixed(1)}`);
  }
  assert.equal(bays.size, cars.length);
  assert.equal(new Set(cars.map(({ uz }) => Math.sign(uz))).size, 2, "all face the same way");
  assert.deepEqual(place({ marks }), cars, "always the same");
});

test("a ramp, a wall, a tree and a road keep their place in a car park", () => {
  const marks = row(0, 200, 0),
    drives = [[at(20, -5), at(40, -5), at(40, 10), at(20, 10)]],
    buildings = [{ p: [at(60, -5), at(80, -5), at(80, 10), at(60, 10)] }],
    roads = [road([[100, -80], [100, 80]], { kind: "service", w: 4 })],
    blocked = (x, z, m) => Math.hypot(...[metres({ x, z })].flatMap(([u, v]) => [u - 150, v - 2])) < m + 0.5;
  const cars = place({ marks, drives, buildings, roads, blocked });
  assert.ok(cars.length > 5);
  for (const o of cars) {
    const [x] = metres(o);
    assert.ok(x < 20 || x > 40, "on the ramp");
    assert.ok(x < 60 - CAR.wide || x > 80 + CAR.wide, "in the wall");
    assert.ok(Math.abs(x - 100) > 2 + CAR.wide, "on the road");
    assert.ok(Math.abs(x - 150) > 1, "in the tree");
  }
});

test("cars along a lane keep to one side, apart from each other and off the corners", () => {
  const roads = [road([[-600, 0], [600, 0]]), road([[0, -300], [0, 300]], { kind: "secondary", w: 12 })],
    crossings = [at(200, 0)],
    cars = place({ roads, crossings });
  assert.ok(cars.length > 10, `${cars.length} cars`);
  const sides = new Set(cars.map((o) => Math.sign(metres(o)[1])));
  assert.equal(sides.size, 1);
  for (const [i, o] of cars.entries()) {
    const [x, z] = metres(o);
    assert.ok(Math.abs(z) + CAR.wide < 3 && Math.abs(z) > 1.5, `${z} m from the middle`);
    assert.ok(Math.abs(x) > 6 + CAR.half, "in the junction");
    assert.ok(Math.abs(x - 200) >= 14, "on the crossing");
    for (const p of cars.slice(i + 1)) assert.ok(Math.abs(metres(p)[0] - x) > 2 * CAR.half + 0.5, "too close");
  }
  for (const more of [{ bridge: true }, { w: 4 }, { kind: "secondary", w: 12 }, { kind: "service" }])
    assert.equal(place({ roads: [road([[-600, 0], [600, 0]], more)] }).length, 0, JSON.stringify(more));
});

test("nothing parks on a steep slope, and phones get fewer cars", () => {
  const marks = Array.from({ length: 30 }, (_, i) => row(-800, 800, -600 + i * 16)).flat();
  assert.equal(place({ marks, ground: (x) => x * 0.3 }).length, 0);
  assert.equal(place({ marks }).length, PARKED_LIMIT.desktop);
  assert.equal(place({ marks, compact: true }).length, PARKED_LIMIT.compact);
  const sloped = place({ marks: row(0, 100, 0), ground: (x) => (x - X) * 0.1 });
  assert.ok(sloped.length > 5);
  for (const { rise, lean } of sloped) assert.ok(Math.abs(rise) < 1e-6 && Math.abs(Math.abs(lean) - 0.1) < 1e-6);
});

test("a car park of a yard brings its bays, if it lies in the chunk", () => {
  const outline = [at(0, 0), at(20, 0), at(20, 16), at(0, 16)],
    marks = row(0, 20, 0),
    lots = [{ box: [X, X + 1, Z, Z + 1], pad: { outline, bays: marks }, paving: null }];
  assert.deepEqual(carParks(lots, [chunk.x, chunk.z, ...SIZE]), [{ marks, drives: [] }]);
  assert.deepEqual(carParks(lots, [chunk.x + 50, chunk.z, ...SIZE]), []);
  assert.deepEqual(carParks(undefined, [chunk.x, chunk.z, ...SIZE]), []);
});

test("the cover of cars knows where they stand", () => {
  const cover = carCover([{ x: X, z: Z, ux: 0, uz: 1, size: 1 }]);
  assert.ok(cover.near(...at(0, 2.2)) && cover.near(...at(0.9, 0)));
  assert.ok(!cover.near(...at(2.2, 0)) && !cover.near(...at(0, 2.6)));
  assert.ok(cover.near(...at(2.2, 0), 1.5) && cover.near(...at(0, 5.2), 3));
  const grid = spotGrid(6),
    item = { x: X, z: Z };
  grid.add(item);
  assert.ok(grid.around(...at(5.9, 0)).includes(item) && !grid.around(...at(13, 0)).length);
});

for (const small of [false, true])
  test(`the ${small ? "plain" : "fine"} shape is closed to the outside and stands on its wheels`, () => {
    const shape = carShape(small),
      { position, normal, color, back } = shape.attributes,
      index = shape.index.array;
    assert.ok(index.length / 3 <= (small ? 32 : 130), `${index.length / 3} triangles`);
    const middle = new T.Vector3(0, 0.6, 0);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(position, index[i + k])),
        n = new T.Vector3().fromBufferAttribute(normal, index[i]);
      const turn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      assert.ok(turn.dot(n) > 0.9, `triangle ${i / 3} is seen from inside`);
      const flat = a.y < 0.05; // the shade on the ground looks up
      assert.ok(flat ? n.y > 0.99 : n.dot(a.clone().sub(middle)) > 0, `triangle ${i / 3} faces inwards`);
    }
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox;
    assert.ok(min.y >= -0.01 && max.y < 1.6 && max.x < 2.5 && max.z < 1.05);
    assert.ok([...back.array].some((n) => n > 0));
    // The shader paints what is brighter than that, see carMaterial().
    const greens = Array.from({ length: color.count }, (_, i) => color.getY(i));
    assert.ok(greens.some((g) => g > 0.9) && greens.some((g) => g < 0.9));
  });

test("the mesh puts every car on its slope, facing its way, in its paint", () => {
  const paint = new T.Color("#e3a02f"),
    car = { x: 3, z: 4, y: 0.5, ux: 0.6, uz: 0.8, rise: 0.1, lean: -0.05, size: 1, look: 0.4 },
    mesh = fleetMesh([car, { ...car, x: 5, paint }], carShape(true), carMaterial());
  const m = new T.Matrix4(),
    c = new T.Color(),
    p = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(m);
  mesh.getMatrixAt(0, m);
  const close = (v, w) => assert.ok(v.distanceTo(new T.Vector3(...w)) < 1e-6, `${v.toArray()} is not ${w}`);
  close(p(0, 0, 0), [3, 0.5, 4]);
  close(p(METRES, 0, 0), [3.6, 0.6, 4.8]);
  close(p(0, 0, METRES), [3 - 0.8, 0.45, 4.6]);
  assert.ok(m.determinant() > 0);
  mesh.getColorAt(0, c);
  assert.ok(Math.abs(c.r - paintOf(0.4).r) < 1e-6);
  mesh.getColorAt(1, c);
  assert.ok(Math.abs(c.r - paint.r) < 1e-6);
  assert.equal(fleetMesh([], carShape(true), carMaterial()), null);
});

test("a car of the streets lies on the slope of its lane", () => {
  const surface = (_, x, z) => 0.08 * (x - X) + 0.05 * (z - Z);
  for (const angle of [0, 1, 2.5, 4]) {
    const [ux, uz] = [Math.cos(angle), Math.sin(angle)],
      car = carOf(surface, { x: X, z: Z, ux, uz, half: 2.45, wide: 1, seg: null });
    assert.ok(Math.abs(car.y) < 1e-9);
    assert.ok(Math.abs(car.rise - (0.08 * ux + 0.05 * uz)) < 1e-9);
    assert.ok(Math.abs(car.lean - (0.05 * ux - 0.08 * uz)) < 1e-9);
    assert.ok(car.paint.isColor);
  }
});
