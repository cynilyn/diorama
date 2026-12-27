// The fence beside the tracks stands between them and the town, and nowhere else.
import test from "node:test";
import assert from "node:assert/strict";
import { addRailFence, planRailFence } from "#engine/rail-fence.js";

const UNIT = 150,
  line = (z) => ({ p: [[0, z / UNIT], [1, z / UNIT], [2, z / UNIT]] }),
  street = { p: [[0, 20 / UNIT], [2, 20 / UNIT]], half: 3 },
  options = { unit: UNIT, town: () => [street], free: () => true };

test("one fence for two tracks, on the side of the street", () => {
  const pieces = planRailFence([line(0), line(4)], options);
  assert(pieces.length > 90, `${pieces.length}`);
  for (const { a, b, nz } of pieces) {
    assert(Math.abs(a[1] * UNIT - 8.9) < 0.01 && Math.abs(b[1] * UNIT - 8.9) < 0.01, `${a[1] * UNIT}`);
    assert(nz > 0.99);
    assert(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT - 3) < 0.01);
  }
  assert.equal(pieces.filter(({ last }) => last).length, 1);
});

test("open country has none, and it leaves a gap where something passes", () => {
  assert.deepEqual(planRailFence([line(0)], { ...options, town: () => [] }), []);
  assert.deepEqual(planRailFence([line(0)], { ...options, town: () => [{ ...street, p: street.p.map(([x]) => [x, 60 / UNIT]) }] }), []);
  const gap = planRailFence([line(0)], { ...options, free: (x) => Math.abs(x * UNIT - 150) > 12 });
  assert.equal(gap.filter(({ last }) => last).length, 2);
  assert(gap.every(({ a, b }) => Math.max(a[0], b[0]) * UNIT < 138.1 || Math.min(a[0], b[0]) * UNIT > 161.9));
  assert.deepEqual(planRailFence([line(0)], { ...options, free: (x) => Math.floor(x * UNIT / 10) % 2 === 0 }), [], "no scraps");
});

test("what is drawn looks outwards, and phones get less of it", () => {
  const pieces = planRailFence([line(0)], options).slice(0, 8),
    draw = (compact) => {
      const at = [], normals = [], index = [];
      addRailFence({ index, push: (x, y, z, ...n) => (at.push([x, y, z]), normals.push(n.slice(0, 3)), at.length - 1) }, pieces, { ground: () => 0, unit: UNIT, vertical: 1 / UNIT, compact, here: () => true });
      for (let i = 0; i < index.length; i += 3) {
        const [p, q, r] = index.slice(i, i + 3).map((k) => at[k]),
          [a, b] = [q, r].map((o) => o.map((v, k) => (v - p[k]) * UNIT)),
          n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        assert(n.reduce((sum, v, k) => sum + v * normals[index[i]][k], 0) > 0, "a face is turned away");
      }
      return at.length;
    };
  assert(draw(true) < draw(false));
});
