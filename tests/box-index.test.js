import test from "node:test";
import assert from "node:assert/strict";
import { indexBoxes, indexPlaces } from "#engine/box-index.js";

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

test("all places closer than a cell are around, and none is listed twice", () => {
  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
    list = Array.from({ length: 600 }, (_, n) => ({ n, x: random() * 20 - 10, z: random() * 20 - 10 })),
    around = indexPlaces(list, 0.8, ({ x, z }) => [x, z]);
  let hits = 0;
  for (let k = 0; k < 300; k++) {
    const [x, z] = [random() * 22 - 11, random() * 22 - 11],
      found = around(x, z);
    assert.equal(new Set(found).size, found.length);
    for (const o of list) if (Math.hypot(o.x - x, o.z - z) < 0.8) assert.ok(found.includes(o), `${o.n} is missing`), hits++;
    assert.ok(found.every((o) => Math.abs(o.x - x) < 1.6 && Math.abs(o.z - z) < 1.6), "nothing from further away");
  }
  assert.ok(hits > 300);
  assert.deepEqual(around(500, 500), []);
});
