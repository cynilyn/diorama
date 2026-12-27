// People on benches keep to their seats.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

const { BACK, FEET, sitters } = await import("#engine/neighborhood-life.js");
const { dress, finePersonShape, heightOf, personShape, WEARS } = await import("#engine/people-figures.js");

const STRETCH = 1.65; // of heights
// bench() of neighborhood.js, as [from, to] in front of its middle and in height.
const SOLID = [[[-0.275, 0.275], [-0.4, 0.45]], [[-0.36, -0.24], [0.45, 0.95]]];

test("one or two sit on a bench, beside each other", () => {
  let pairs = 0;
  for (let look = 0; look < 1; look += 0.01) {
    const there = sitters(look);
    assert.deepEqual(sitters(look), there);
    for (const o of there) assert.ok(Math.abs(o.u) + 0.3 <= 0.9 && o.look >= 0 && o.look < 1);
    if (there.length === 2) assert.ok(there[1].u - there[0].u > 0.6, "they sit in each other");
    pairs += there.length === 2;
    // Nobody is a child, holds a parasol or has a bag that would stick in the back of the bench.
    for (const [i, { wears }] of dress(there.map((o) => ({ ...o, sits: true }))).entries()) {
      assert.ok(wears & WEARS.sits && !(wears & (WEARS.pack | WEARS.tote | WEARS.parasol)));
      assert.equal(heightOf({ ...there[i], sits: true }), 1, "the bench fits them");
    }
  }
  assert.ok(pairs > 25 && pairs < 65);
});

test("who sits has level thighs on the seat, the feet on the ground and nothing in the wood", () => {
  for (const [name, g] of [["fine", finePersonShape()], ["plain", personShape()]]) {
    const { position, seat, worn, shadeOf } = g.attributes,
      at = Array.from({ length: position.count }, (_, i) =>
        new T.Vector3(position.getX(i) + seat.getX(i) - BACK, (position.getY(i) + seat.getY(i)) * STRETCH, position.getZ(i) + seat.getZ(i)));
    assert.ok(at.every((q) => [q.x, q.y, q.z].every(Number.isFinite)));
    for (const clothes of [0, WEARS.hem | WEARS.bob | WEARS.long | WEARS.open, WEARS.tail | WEARS.cap]) {
      const wears = clothes | WEARS.sits | WEARS.free,
        p = new T.Vector3();
      let low = Infinity,
        front = 0,
        top = 0;
      for (let i = 0; i < g.index.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => g.index.getX(i + k));
        if (shadeOf.getZ(a) || (worn.getX(a) && !(worn.getX(a) & wears))) continue;
        for (let u = 0; u <= 4; u++)
          for (let v = 0; v <= 4 - u; v++) {
            p.set(0, 0, 0).addScaledVector(at[a], u / 4).addScaledVector(at[b], v / 4).addScaledVector(at[c], 1 - (u + v) / 4);
            for (const [[x0, x1], [y0, y1]] of SOLID)
              assert.ok(p.x < x0 + 0.005 || p.x > x1 - 0.005 || p.y < y0 * STRETCH || p.y > y1 * STRETCH - 0.02, `${name}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)} is in the bench`);
            low = Math.min(low, p.y);
            front = Math.max(front, p.x);
            top = Math.max(top, p.y);
            // What is right above the seat rests on it.
            if (p.x > 0 && p.x < 0.25 && p.y < 1) assert.ok(p.y > 0.7, `${name}: a leg goes through the seat`);
          }
      }
      assert.ok(Math.abs(low) < 1e-6, `${name}: the feet are at ${low}`);
      assert.ok(front <= FEET, `${name}: ${front} m to the front`);
      assert.ok(top > 1.95 && top < 2.2, `${name}: ${top} m high`);
    }
  }
});
