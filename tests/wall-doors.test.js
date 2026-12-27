// Every building has a way in: a shop front, a shaft, an open ground floor, or a door of wall-doors.js.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { regionGround: ground, loadRegion } = await import("#engine/region.js");
const { createFacades } = await import("#engine/region-facades.js");
const { addDoor, DOORS, doorKind, planDoor } = await import("#engine/wall-doors.js");
const { within } = await import("#engine/known-places.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT,
  map = loadRegion(),
  facades = createFacades({ ground, unit: UNIT, vertical: VERTICAL });
facades.classify(map);
const { doors, covers } = facades.doorsOf(map.buildings, map.roads),
  wanting = map.buildings.filter((b) => doorKind(b, facades.sidesOf(b.p).sides, UNIT));

test("hardly any building goes without a way in", () => {
  assert(wanting.length > 50, `${wanting.length} need a door`);
  const none = wanting.filter((b) => !doors.has(b));
  assert(none.length <= wanting.length * 0.04, `${none.length} of ${wanting.length} have none: ${none.slice(0, 9).map(({ box }) => `${((box[0] + box[1]) * UNIT / 2).toFixed()},${((box[2] + box[3]) * UNIT / 2).toFixed()}`).join(" ")}`);
});

test("a door has room on its wall, and nobody else's wall right before it", () => {
  for (const [b, { kind, s, wall }] of doors) {
    const { half, roof } = DOORS[kind];
    assert(s - half > 0.3 && s + half < wall.length - 0.3, `${s} of ${wall.length}`);
    for (const out of [0.3, roof]) {
      const [x, z] = wall.at(s, out);
      assert(covers(x, z), "its step is kept free");
      for (const o of map.buildings) if (o !== b && x > o.box[0] && x < o.box[1] && z > o.box[2] && z < o.box[3]) assert(!within(o.p, x, z), "no door into a neighbour");
    }
  }
});

test("a door is on the side of the street, and a large house is entered in the middle", () => {
  const side = (nx, nz, length, a) => ({ nx, nz, ux: -nz, uz: nx, length, at: (s, out) => [(a[0] - nz * s + nx * out) / UNIT, (a[1] + nx * s + nz * out) / UNIT] }),
    sides = [side(0, 1, 30, [30, 12]), side(1, 0, 12, [30, 0]), side(0, -1, 30, [0, 0]), side(-1, 0, 12, [0, 12])],
    street = ([x, z]) => ({ x, z: 20 / UNIT, metres: Math.abs(20 - z * UNIT) }),
    plan = (blocked) => planDoor({ x: 0.1, z: 0.1, sides }, "hall", { street, blocked });
  assert.deepEqual(plan(() => false), { side: 0, s: 15 });
  assert.equal(plan((wall) => wall === sides[0]).side !== 0, true, "another wall where that one is blocked");
  assert.equal(plan(() => true), null);
});

test("what is drawn looks outwards and stays near its wall", () => {
  for (const kind of Object.keys(DOORS)) for (const compact of [false, true]) {
    const at = [], normals = [], index = [];
    addDoor({ index, push: (x, y, z, ...n) => (at.push([x, y, z]), normals.push(n.slice(0, 3)), at.length - 1) },
      { a: [0, 0], ux: 1, uz: 0, nx: 0, nz: -1, foot: 0 }, 6, kind, 0.3, { unit: 1, vertical: 1, compact });
    for (const [x, y, z] of at) assert(x > 2 && x < 10 && z < 0.01 && z > -4 && y > -0.7 && y < 4, `${kind} ${[x, y, z]}`);
    for (let i = 0; i < index.length; i += 3) {
      const [p, q, r] = index.slice(i, i + 3).map((k) => at[k]),
        [a, b] = [q, r].map((o) => o.map((v, k) => v - p[k])),
        n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      assert(n.reduce((sum, v, k) => sum + v * normals[index[i]][k], 0) > 0, `${kind}: a face is turned away`);
    }
    assert(at.length < 200);
  }
});

test("the door of a house on a raised yard opens to that, beside its steps", async () => {
  const { homePlots } = await import("#engine/home-plots.js"),
    { onSteps, planTerraces, terraceIndex } = await import("#engine/house-terraces.js"),
    own = createFacades({ ground, unit: UNIT, vertical: VERTICAL }),
    terraces = planTerraces(homePlots(map, UNIT).near(map.bounds ?? [-9, 9, -9, 9]), map.buildings, { ground, unit: UNIT, vertical: VERTICAL }),
    index = terraceIndex(terraces, UNIT);
  assert(terraces.length > 30, `${terraces.length} raised yards`);
  own.raise(index);
  own.classify(map);
  const { doors: found } = own.doorsOf(map.buildings, map.roads),
    wanted = terraces.filter(({ b }) => wanting.includes(b)),
    without = wanted.filter(({ b }) => !found.has(b));
  assert(without.length <= wanted.length * 0.06, `${without.length} of ${wanted.length} have none`);
  for (const terrace of wanted) {
    const door = found.get(terrace.b);
    if (!door || !terrace.way) continue;
    const q = door.wall.at(door.s, 0.8);
    assert.equal(index.at(...q), terrace);
    assert(!onSteps(terrace, ...door.wall.at(door.s, 0.5), UNIT));
    // The house begins at the level of its yard, not at the lowest ground around it.
    assert(own.seat(terrace.b).top > terrace.level + terrace.b.h * VERTICAL * 0.99);
  }
});
