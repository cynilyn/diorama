// What stands about in the yards of works and on the fields.
import test from "node:test";
import assert from "node:assert/strict";
import { inside } from "#engine/block-paving.js";
import { addStock, FARM, MARKET, planStock, PLOTS, stockCover, YARD } from "#engine/yard-stock.js";

const UNIT = 150,
  VERTICAL = 1.65 / UNIT,
  square = (kind, x0, x1, z0, z1) => ({ kind, rings: [[[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((q) => q.map((n) => n / UNIT))], box: [x0, x1, z0, z1].map((n) => n / UNIT) }),
  works = square("industrial", 0, 200, 0, 150),
  field = square("farmland", 300, 600, 0, 200),
  lane = { kind: "minor", w: 5, p: [[300 / UNIT, 100 / UNIT], [600 / UNIT, 100 / UNIT]] },
  kit = { unit: UNIT, vertical: VERTICAL, ground: () => 0.2, angleOf: () => 0.3, free: () => true };
const corners = ({ x, z, u, v, half: [a, b] }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + (u * s * a - v * t * b) / UNIT, z + (v * s * a + u * t * b) / UNIT]);
const newBatch = () => ({
  position: [], index: [], boxes: 0,
  push(x, y, z, nx, ny, nz, c) {
    assert.ok([x, y, z, nx, ny, nz].every(Number.isFinite) && c.isColor);
    return this.position.push([x, y, z]) - 1;
  },
  add(p, foot, top, metres, wall, roof) {
    assert.ok(top > foot && wall.isColor && roof.isColor, `${foot} to ${top}`);
    this.boxes++;
    for (const [x, z] of p) this.position.push([x, foot, z], [x, top, z]);
  },
});

test("yards get the goods of works and fields those of farms, all of it on their own ground and apart", () => {
  const stock = planStock([works, field], [lane], kit);
  const [inYard, onField] = [works, field].map(({ rings }) => stock.filter(({ x, z }) => inside(rings, [x, z])));
  assert.equal(inYard.length + onField.length, stock.length);
  assert.ok(inYard.length > 25 && inYard.every(({ kind }) => kind in YARD), `${inYard.length}`);
  assert.ok(onField.length > 8 && onField.every(({ kind }) => kind in FARM || kind in PLOTS), `${onField.length}`);
  for (const [rings, list] of [[works.rings, inYard], [field.rings, onField]])
    for (const o of list) assert.ok(corners(o).every((q) => inside(rings, q)), `${o.kind} reaches over the border`);
  stock.forEach((a, i) => stock.slice(i + 1).forEach((b) => assert.ok(!corners(a).some((q) => inside([corners(b)], q)), `${a.kind} in ${b.kind}`)));
  assert.deepEqual(planStock([works, field], [lane], kit), stock, "the same every time");
});

test("nothing stands where something else is, nor level goods on a slope", () => {
  const free = (x, z) => x * UNIT > 100,
    stock = planStock([works], [], { ...kit, free });
  assert.ok(stock.length > 8);
  for (const o of stock) assert.ok(corners(o).every(([x]) => x * UNIT > 99), o.kind);
  assert.deepEqual(planStock([works], [], { ...kit, ground: (x) => x * 0.4 * UNIT * VERTICAL }), []);
  assert.deepEqual(planStock([square("residential", 0, 200, 0, 200)], [lane], kit), []);
});

test("nor on what else is drawn on that ground, such as a burial ground", () => {
  const graves = square("cemetery", 350, 520, 20, 180),
    bare = square("grass", 20, 120, 20, 120),
    before = planStock([works, field], [lane], kit),
    stock = planStock([works, field, graves, bare], [lane], kit),
    meets = ({ rings }) => (o) => [[o.x, o.z], ...corners(o)].some((q) => inside(rings, q));
  for (const area of [graves, bare]) {
    assert.ok(before.some(meets(area)), `${area.kind}: something would be there`);
    assert.ok(!stock.some(meets(area)), area.kind);
  }
  assert.ok(stock.length > 8);
});

test("only herons stand where the rice was just planted, as that is under water", () => {
  const wetOf = () => ([x]) => x * UNIT < 450,
    dry = planStock([field], [lane], kit),
    stock = planStock([field], [lane], { ...kit, wetOf }),
    west = (list) => list.filter(({ x }) => x * UNIT < 447);
  assert.ok(west(dry).some(({ kind }) => kind !== "herons"));
  assert.ok(west(stock).length && west(stock).every(({ kind }) => kind === "herons"), JSON.stringify(west(stock).map(({ kind }) => kind)));
  assert.ok(stock.some(({ kind, x }) => kind !== "herons" && x * UNIT > 450));
});

test("beside a market stand a truck or two and piles of goods, off its front, its stalls and the ways in at its ends", () => {
  const walls = (x, z, wide, deep) => [[[x, z + deep], [1, 0], [0, 1], wide], [[x + wide, z + deep], [0, -1], [1, 0], deep], [[x + wide, z], [-1, 0], [0, -1], wide], [[x, z], [0, 1], [-1, 0], deep]]
    .map(([a, [ux, uz], [nx, nz], l]) => ({ a: { x: a[0] / UNIT, y: a[1] / UNIT }, ux, uz, nx, nz, l: l / UNIT }));
  let trucks = 0;
  for (const x of [0, 137, 291, 404, 555]) {
    const sides = walls(x, 40, 60, 20),
      markets = [{ sides, front: sides[0] }],
      stock = planStock([], [], { ...kit, markets });
    assert.ok(stock.length > 12 && stock.every(({ kind }) => kind in MARKET), `${stock.length}`);
    const own = stock.filter(({ kind }) => kind === "truck").length;
    trucks += own;
    assert.ok(own >= 1 && own <= 2, `${own} trucks`);
    for (const o of stock) for (const [u, v] of corners(o).map((q) => q.map((n) => n * UNIT))) {
      const out = Math.max(x - u, u - x - 60, 40 - v, v - 60);
      assert.ok(out > 4.2, `${o.kind} among the stalls`);
      assert.ok(v < 60 || u < x || u > x + 60, `${o.kind} before the front`);
      if (u < x || u > x + 60) assert.ok(Math.abs(v - 50) > 3.3 || v < 40 || v > 60, `${o.kind} in the way in`);
    }
    assert.deepEqual(planStock([], [], { ...kit, markets, free: () => false }), []);
    // The front is known by its place, also if it was worked out once more, and without one there is nothing.
    const nudged = { ...sides[0], a: { x: sides[0].a.x + 1e-12, y: sides[0].a.y } };
    assert.deepEqual(planStock([], [], { ...kit, markets: [{ sides, front: nudged }] }), stock);
    assert.deepEqual(planStock([], [], { ...kit, markets: [{ sides, front: { a: { x: 9, y: 9 } } }] }), []);
    const small = walls(x, 40, 20, 10);
    assert.ok(planStock([], [], { ...kit, markets: [{ sides: small, front: small[0] }] }).filter(({ kind }) => kind === "truck").length <= 1);
  }
  assert.ok(trucks > 5);
});

test("a place is covered as far as they reach", () => {
  const o = { kind: "lorry", x: 1, z: 1, u: 0, v: 1, half: YARD.lorry.slice(0, 2), seed: 0 },
    covers = stockCover([o], UNIT);
  assert.ok(covers(1, 1) && covers(1, 1 + 4.2 / UNIT) && !covers(1, 1 + 4.6 / UNIT) && covers(1, 1 + 4.6 / UNIT, 0.5));
  assert.ok(covers(1 + 1.5 / UNIT, 1) && !covers(1 + 2 / UNIT, 1));
  assert.ok(!stockCover([], UNIT)(1, 1, 99));
});

test("each kind is drawn within its own ground, and with less on a phone", () => {
  for (const [kind, [a, b]] of Object.entries({ ...YARD, ...MARKET, ...FARM, ...PLOTS }))
    for (const [x, z] of [[1, 1], [2.3, 0.4], [-1.2, 0.7]]) {
      const o = { kind, x, z, u: 1, v: 0, half: [a, b], seed: 0.5 },
        [full, phone] = [false, true].map((compact) => {
          const batch = newBatch();
          addStock(batch, [o], { ...kit, compact, here: () => true });
          return batch;
        });
      assert.ok(full.position.length > 10, kind);
      assert.ok(phone.position.length <= full.position.length, kind);
      for (const [px, , pz] of full.position)
        assert.ok(Math.abs(px - x) * UNIT < a + 0.45 && Math.abs(pz - z) * UNIT < b + 0.45, `${kind}: ${((px - x) * UNIT).toFixed(2)}, ${((pz - z) * UNIT).toFixed(2)}`);
    }
  const none = newBatch();
  addStock(none, [{ kind: "drums", x: 1, z: 1, u: 1, v: 0, half: [1, 1], seed: 0 }], { ...kit, here: () => false });
  assert.equal(none.position.length, 0);
});
