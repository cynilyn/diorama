import test from "node:test";
import assert from "node:assert/strict";
import { indexBoxes } from "#engine/box-index.js";

test("everything whose box meets another is found, and nothing else, in its order and once", () => {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const box = (size) => {
    const x = random() * 90 - 45, z = random() * 100 - 50;
    return [x, x + random() * size, z, z + random() * size];
  };
  const list = Array.from({ length: 800 }, (_, n) => ({ n, box: box(n % 10 ? 0.4 : 12) }));
  const near = indexBoxes(list);
  const meet = (a, b) => a[0] <= b[1] && a[1] >= b[0] && a[2] <= b[3] && a[3] >= b[2];
  let hits = 0;
  for (let k = 0; k < 300; k++) {
    const wanted = box(k % 5 ? 1 : 30),
      expected = list.filter((o) => meet(o.box, wanted)).map(({ n }) => n),
      found = near(wanted).map(({ n }) => n);
    assert.deepEqual(found, expected);
    hits += found.length;
  }
  assert.ok(hits > 500);
  assert.ok(near([0, 0.1, 0, 0.1]).length < 100, "far less than all of them");
});
