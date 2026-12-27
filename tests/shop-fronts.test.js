// The number of a shop front, which the shader and the signs have to agree on.
import test from "node:test";
import assert from "node:assert/strict";
import { facadeHelpers, facadeShader } from "#engine/region-facades.js";
import { frontNumber, frontOf, shopsAlong, stepped } from "#engine/shop-fronts.js";
import { planGoods } from "#engine/shop-goods.js";
import { planSigns } from "#engine/shop-signs.js";
import { glassOf } from "#engine/sign-words.js";

const f = Math.fround,
  mod = (x, y) => f(x - f(y * Math.floor(f(x / y))));

test("a graphics chip counts to the same number as the signs do", () => {
  const [a, b, c, d, e, g] = frontNumber.match(/\d+\./g).map(Number);
  assert.deepEqual([a, b, c, d, e, g], [511, 73, 151, 509, 57, 1021]);
  assert.ok(facadeHelpers.includes(frontNumber) && facadeShader.includes("float n=frontNumber(unit,seed);"));
  let shut = 0, twin = 0;
  for (let k = 0; k <= 511; k++)
    for (let unit = 0; unit < 40; unit++) {
      // In single precision, as in the shader, with the seed on the steps that it rounds to.
      const p = Math.floor(mod(f(f(f(Math.floor(f(f(f(k / a) * a) + 0.5)) * b) + f(unit * c)) + 0.5), d)),
        n = f(f(Math.floor(mod(f(f(p * f(p + e)) + 0.5), g)) + 0.5) / g),
        own = frontOf(unit, k / 511);
      assert.ok(Math.abs(n - own.n) < 1e-6, `seed ${k}, shop ${unit}`);
      shut += own.shut;
      twin += own.twin;
    }
  const all = 512 * 40;
  assert.ok(shut / all > 0.14 && shut / all < 0.22, `${shut / all} are closed`);
  assert.ok(twin / all > 0.25 && twin / all < 0.35, `${twin / all} have a door in the middle`);
});

test("signs count as many shops on a wall as the shader paints", () => {
  assert.ok(facadeShader.replace(/\s+/g, "").includes("floatunits=max(1.,floor(wide/5.+.5))") && facadeShader.includes("wide=max(vSpan.x*.1,.5)"));
  for (let length = 5; length < 60; length += 0.0037) {
    const wide = f(Math.round(length * 10) * f(0.1)); // as Prisms.add() packs it
    assert.equal(shopsAlong(length), Math.max(1, Math.floor(f(f(wide / 5) + 0.5))), `${length} m`);
  }
  assert.equal(shopsAlong(7.456), 2);
  for (let n = 0.05; n < 0.95; n += 0.00013) assert.equal(Math.floor(f(f(f(8 * 3 + 2 + stepped(n)) - 26) * 511) + 0.5), Math.round(n * 511));
});

test("nobody writes on a shutter or on the door in the middle, or puts goods before a closed shop", () => {
  const wall = { length: 40, faces: true, units: 8, a: [0, 0], ux: 1, uz: 0, nx: 0, nz: -1 },
    count = { shut: 0, middle: 0, glass: 0, goods: 0 };
  for (let i = 0; i < 200; i++) {
    const front = (unit) => frontOf(unit, (i % 100) / 100),
      signs = planSigns({ x: i * 0.37, z: i * 0.11, metres: 12, ground: 4, storey: 3.2, floors: 2, sides: [wall], front }, i % 2 ? "common" : "market").map((o) => ({ ...wall, ...o })),
      unitOf = ({ s }) => Math.floor(s / 5);
    for (const o of signs.filter((q) => q.glass)) {
      const { shut, twin } = front(unitOf(o)),
        middle = (unitOf(o) + 0.5) * 5;
      count.glass++;
      assert.ok(!shut, `${o.word} on a shutter`);
      const word = signs.find((q) => !q.glass && !q.upright && q.y < 4 && unitOf(q) === unitOf(o)).word;
      if (twin && glassOf[word].length === 3) { count.middle++; assert.ok(Math.abs(o.s - middle) > 0.9, o.word); }
    }
    count.shut += signs.filter((o) => o.shut).length;
    for (const { sign } of planGoods(signs, { unit: 150, free: () => true })) { count.goods++; assert.ok(!front(unitOf(sign)).shut); }
  }
  assert.ok(Object.values(count).every((n) => n > 50), JSON.stringify(count));
});
