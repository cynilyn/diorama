// What shops put out on the pavement.
import test from "node:test";
import assert from "node:assert/strict";
import { GOODS_CAP, ROOM, addGoods, footOf, planGoods } from "#engine/shop-goods.js";
import { goodsOf, specialty, street } from "#engine/sign-words.js";

const UNIT = 150,
  unit = UNIT,
  words = [...new Set([...Object.values(street).flat(), ...specialty])],
  // Shops side by side along a wall that looks north, 6 m each.
  signs = Array.from({ length: 300 }, (_, i) => ({ a: [i * 0.0137, i * 0.21], ux: 1, uz: 0, nx: 0, nz: -1, s: 4, wide: 5, y: 3.9, tall: 0.9, word: words[i % words.length] })),
  open = () => true,
  spot = ({ sign, s, kind }, k, out) => [sign.a[0] + (s + k * ROOM[kind][0]) / UNIT, sign.a[1] - out / UNIT];

test("goods suit the word on the sign, and every kind exists", () => {
  for (const [word, kinds] of Object.entries(goodsOf)) {
    assert(words.includes(word), word);
    for (const kind of kinds) assert(ROOM[kind], kind);
  }
  const goods = planGoods(signs, { unit, free: open });
  assert(goods.length > 200 && goods.length < 290, `${goods.length}`);
  for (const { kind, sign } of goods) assert.equal(kind, goodsOf[sign.word]?.[0] ?? "menu");
  assert.equal(new Set(goods.map(({ kind }) => kind)).size, Object.keys(ROOM).length, "all kinds are seen");
});

test("where people pass, a smaller thing or nothing stands there", () => {
  // Only the first metre and a half before a wall is free.
  const free = (x, z) => ((Math.round(z / 0.21 + 0.4) * 0.21 - z) * UNIT) < 1.5;
  const goods = planGoods(signs, { unit, free });
  assert(goods.length > 200);
  for (const o of goods) {
    assert(ROOM[o.kind][1] < 1.1, o.kind);
    for (const k of [-0.5, 0, 0.5]) assert(free(...spot(o, k, 0.45 + ROOM[o.kind][1])));
  }
  assert.equal(planGoods(signs, { unit, free: () => false }).length, 0);
});

test("signs upstairs, upright ones, names of places and closed shops put nothing out", () => {
  for (const change of [{ y: 7.5 }, { shut: true }, { upright: true }, { look: {} }])
    assert.equal(planGoods(signs.map((o) => ({ ...o, ...change })), { unit, free: open }).length, 0);
});

test("the umbrella of a cart needs a front that is high enough", () => {
  const kinds = (y) => new Set(planGoods(signs.map((o) => ({ ...o, y })), { unit, free: open }).map(({ kind }) => kind));
  assert(kinds(3.9).has("cart") && !kinds(3.1).has("cart") && kinds(3.1).has("table"));
});

test("whether something would slide is known before it is drawn", () => {
  const vertical = 1.65 / UNIT,
    [item] = planGoods(signs, { unit, free: open }),
    [flat, steep] = [0, 0.6].map((k) => footOf(item, { unit, vertical, level: (x) => 0.5 + x * UNIT * k * vertical }));
  assert.equal(flat, 0.5);
  assert.equal(steep, null);
});

test("all stand on the pavement within their room, and none on a slope", () => {
  const vertical = 1.65 / UNIT,
    make = () => ({ position: [], index: [], push(...v) { this.position.push(v[0], v[1], v[2]); return this.position.length / 3 - 1; } }),
    goods = planGoods(signs, { unit, free: open });
  for (const o of goods.slice(0, 80)) {
    const batch = make(),
      [drawn] = addGoods(batch, [o], { unit, vertical, level: () => 0.5 });
    assert.equal(drawn.kind, o.kind);
    let foot = Infinity;
    for (let i = 0; i < batch.position.length; i += 3) {
      const [x, y, z] = batch.position.slice(i, i + 3),
        out = (o.sign.a[1] - z) * UNIT, along = (x - o.sign.a[0]) * UNIT - o.s;
      foot = Math.min(foot, y);
      assert(out > 0.2 && out < 0.45 + ROOM[o.kind][1] + (y > 0.5 + 1.7 * vertical ? 0.35 : 0.1), `${o.kind} ${out}`);
      assert(Math.abs(along) < ROOM[o.kind][0] / 2 + 0.15, `${o.kind} ${along}`);
      assert(y < 0.5 + 2.6 * vertical);
    }
    assert(Math.abs(foot - 0.5) < 1e-9, o.kind);
    assert.equal(addGoods(make(), [o], { unit, vertical, level: (x) => x * 0.2 * 1.65 }).length, ROOM[o.kind][0] > 1.5 ? 0 : 1);
  }
  const all = make();
  addGoods(all, [...goods, ...goods], { unit, vertical, level: () => 0 });
  assert(all.position.length / 3 < GOODS_CAP + 500);
});
