// Forecourts of the specialty shops, in small made-up streets.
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
const { addSpecialtyShops, createRoadIndex, shopTypes } =
  await import("#engine/specialty-shops.js");
const { addShopPavement, createObstacleIndex, doorWay } = await import("#engine/shop-pavement.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const metre = { unit: UNIT, vertical: VERTICAL };

function newBatch() {
  return {
    position: [],
    normal: [],
    color: [],
    index: [],
    push(x, y, z, nx, ny, nz, c, u, v, kind) {
      assert(c.isColor);
      assert.equal(kind, -1, "Paving would show windows or glow");
      this.position.push(x, y, z);
      this.normal.push(nx, ny, nz);
      this.color.push(c.getHex());
      return this.position.length / 3 - 1;
    },
  };
}
/** Finite values, unit normals, and triangles that face the way they are lit. */
function sound({ position, normal, index }, what) {
  assert([...position, ...normal].every(Number.isFinite), `${what}: a number is missing`);
  assert.equal(new Set(index).size, position.length / 3, `${what}: loose vertices`);
  const at = (list, n) => new T.Vector3().fromArray(list, n * 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(position, index[i + k])),
      n = at(normal, index[i]);
    assert(Math.abs(n.length() - 1) < 1e-6, `${what}: normal ${i / 3}`);
    assert(b.sub(a).cross(c.sub(a)).dot(n) > 0, `${what}: triangle ${i / 3} faces away`);
  }
}
const onFront = ({ a, ux, uz, nx, nz }, s, out) => [
  a[0] + (s * ux + out * nx) / UNIT,
  a[1] + (s * uz + out * nz) / UNIT,
];
const surveyOn = (ground) => createFacades({ ground, ...metre }).shopSeat;

// ---------------------------------------------------------------- Made-up streets

const metres = (list) => list.map(([x, z]) => [x / UNIT, z / UNIT]);
const house = { p: metres([[0, 0], [14, 0], [14, 12], [0, 12]]) };
// The front looks towards -z.
const front = { a: [0, 0], b: [14 / UNIT, 0], ux: 1, uz: 0, nx: 0, nz: -1, length: 14, mid: 7, half: 5 };
const siteOf = (type = 0) => ({ building: house, x: 7 / UNIT, z: 6 / UNIT, type, front, more: [], open: true });
function pave(sites, { map = {}, ground = () => 0, compact = false, taken } = {}) {
  const batch = newBatch();
  const built = addShopPavement(batch, sites, surveyOn(ground), {
    ...metre, ground, compact, taken,
    paved: createRoadIndex(map.roads ?? [], UNIT),
    blocked: createObstacleIndex({ buildings: [house], ...map }, UNIT),
  });
  return { batch, ...built };
}
const road = (z, more = {}) => ({ kind: "minor", bridge: false, w: 6, p: metres([[-50, z], [60, z]]), ...more });

test("a forecourt fills the free ground and shrinks before a road", () => {
  const [open] = pave([siteOf()]).patches,
    [tight] = pave([siteOf()], { map: { roads: [road(-7.5)] } }).patches;
  assert(open.depth > 4 && open.s1 - open.s0 > 13);
  assert(tight.depth >= 2 && tight.depth < open.depth);
  assert(7.5 - 3 - tight.depth >= 0.8, `The kerb is ${4.5 - tight.depth} m from the asphalt`);
});

test("without room there is no forecourt", () => {
  const block = (x0, x1, z0, z1) => ({ p: metres([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) });
  const cases = {
    road: { map: { roads: [road(-4)] } },
    rail: { map: { roads: [road(-5, { kind: "rail", w: 5 })] } },
    stream: { map: { streams: [{ w: 3, p: road(-3).p }] } },
    building: { map: { buildings: [house, block(-10, 30, -8, -1.5)] } },
    // Smaller than a paver, and in the middle of the front.
    post: { map: { buildings: [house, block(6.8, 7.2, -1.6, -1.2)] } },
    water: { map: { areas: [{ kind: "water", rings: [block(-90, 90, -90, 90).p] }] } },
    stop: { taken: () => true },
  };
  for (const [name, options] of Object.entries(cases)) {
    const { patches, batch, covers } = pave([siteOf()], options);
    assert.equal(patches.length, 0, name);
    assert.equal(batch.position.length, 0, name);
    assert(!covers(...onFront(front, 7, 1)), name);
  }
  assert.equal(pave([{ ...siteOf(), open: false }]).patches.length, 0, "a shop without a front");
});

test("two shops never pave the same ground", () => {
  // The other wall looks back over a lane of 6 m.
  const facing = {
    ...siteOf(), x: 7 / UNIT, z: -12 / UNIT,
    building: { p: metres([[0, -18], [14, -18], [14, -6], [0, -6]]) },
    front: { ...front, a: [14 / UNIT, -6 / UNIT], b: [0, -6 / UNIT], ux: -1, nz: 1 },
  };
  const { patches } = pave([siteOf(), facing], { map: { buildings: [house, facing.building] } });
  assert(patches.length > 0);
  const deep = patches.reduce((sum, p) => sum + p.depth, 0);
  assert(deep <= 6, `Forecourts of ${deep} m in a lane of 6 m`);
});

for (const compact of [false, true])
  test(`every kind of shop is sound, also on a slope (${compact ? "compact" : "desktop"})`, () => {
    const ground = (x, z) => 0.05 * x + 0.12 * z;
    const kinds = new Set();
    shopTypes.forEach(({ name }, type) => {
      const { batch, props, patches } = pave([siteOf(type)], { ground, compact });
      sound(batch, name);
      assert.equal(patches.length, 1, name);
      for (const { kind, x, z } of props) {
        kinds.add(kind);
        const s = x * UNIT,
          out = -z * UNIT;
        // The door is within 1.75 m of one end of the front, which runs from 2 to 12.
        const fromDoor = doorWay(siteOf(type), type) > 0 ? s - 2 : 12 - s;
        assert(fromDoor > 2.6 && fromDoor < 10, `${name}: a ${kind} stands at the door`);
        assert(out > 1 && out < patches[0].depth, `${name}: a ${kind} leaves the pavers`);
      }
      for (let i = 0; i < batch.position.length; i += 3) {
        const [x, y, z] = batch.position.slice(i, i + 3);
        const up = (y - ground(x, z)) / VERTICAL;
        assert(up > -0.6 && up < 2, `${name} reaches ${up} m`);
        assert(z <= 1e-9 && -z * UNIT < 6.4, `${name} is ${-z * UNIT} m before the wall`);
      }
    });
    assert.deepEqual([...kinds].sort(), ["bench", "board", "planter"]);
  });

test("mats lie where the shops have their doors", () => {
  // The threshold is the only part of a front in its colour.
  const threshold = new T.Color("#a5a39b").getHex();
  for (let type = 0; type < shopTypes.length; type++) {
    const site = { ...siteOf(type), theme: { accent: "#888888" } };
    const xs = [];
    const batch = {
      index: [],
      count: 0,
      push(x, y, z, nx, ny, nz, c) {
        if (c.getHex() === threshold) xs.push(x * UNIT);
        return this.count++;
      },
    };
    addSpecialtyShops(batch, [site], surveyOn(() => 0), { ...metre, compact: true });
    assert(xs.length > 0, "The threshold has another colour now");
    const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
    assert(Math.abs(middle - (7 + doorWay(site, type) * (1.05 - 5))) < 1e-6, shopTypes[type].name);
  }
});
