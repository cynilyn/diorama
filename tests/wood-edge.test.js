import test from "node:test";
import assert from "node:assert/strict";
import { baysOf, paintFringe, roughEdge, strayed, WAVES } from "#engine/wood-edge.js";

const UNIT = 150;
const m = (...points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const most = Math.hypot(1, 1) * WAVES.reduce((sum, [, n]) => sum + n, 0);
const wood = [m([0, 0], [300, 0], [300, 200], [0, 200]), m([100, 80], [160, 80], [160, 120], [100, 120])];
const areaOf = (p) => Math.abs(p.reduce((sum, [x, z], i) => {
  const [u, v] = p[(i + 1) % p.length];
  return sum + x * v - u * z;
}, 0)) / 2 * UNIT * UNIT;

test("the tree line of a wood has bays, and reaches its border between them", () => {
  const bays = baysOf(wood).filter(({ z }) => z === 0),
    deep = Array.from({ length: 100 }, (_, i) => Math.max(0, ...bays.filter(({ x, r }) => Math.abs(x * UNIT - 3 * i) < r * UNIT).map(({ r }) => r * UNIT)));
  assert.ok(Math.max(...deep) > 8 && Math.max(...deep) < 18, `${Math.max(...deep)} m`);
  const share = deep.filter((r) => r > 0).length / 100;
  assert.ok(share > 0.3 && share < 0.95, `${share} of a side`);
  // The same place has the same bay, whichever outline it belongs to.
  const [first] = baysOf([m([0, 0], [300, 0], [300, -50], [0, -50])]);
  assert.deepEqual(first, baysOf(wood)[0]);
});

test("no side of a wood stays straight, and none strays far or tears", () => {
  const rings = roughEdge(wood);
  assert.equal(rings, roughEdge(wood), "worked out once");
  assert.equal(rings.length, 2);
  rings.forEach((ring, k) => {
    ring.forEach((q, i) => {
      const next = ring[(i + 1) % ring.length];
      assert.ok(Math.hypot(q[0] - next[0], q[1] - next[1]) * UNIT < 9, "a gap in the outline");
    });
    // It covers about as much as before.
    assert.ok(Math.abs(areaOf(ring) / areaOf(wood[k]) - 1) < (k ? 0.25 : 0.05));
  });
  const top = rings[0].slice(0, Math.round(300 / 3.5)).map(([, z]) => z * UNIT);
  assert.ok(Math.max(...top) - Math.min(...top) > 4, "still a ruler");
  assert.ok(top.every((z) => Math.abs(z) <= most));
  // In waves, not in steps.
  for (let i = 1; i < top.length; i++) assert.ok(Math.abs(top[i] - top[i - 1]) < 4);
});

test("two woods that share a side still do", () => {
  const [left, right] = [m([0, 0], [70, 0], [70, 70], [0, 70]), m([70, 0], [140, 0], [140, 70], [70, 70])].map((p) => roughEdge([p])[0]);
  const shared = (p) => p.filter((q) => right.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 1e-9)).length;
  assert.ok(shared(left) >= 70 / 3.5);
  assert.deepEqual(strayed([1, 2]), strayed([1, 2]));
});

test("bushes stand in the same places in every painting that shows them", () => {
  /** The dots of a painting: where a dash without a length starts, in metres. */
  const dots = (rect) => {
    const found = [];
    let line = [], apart = 0;
    const ctx = {
      save() {}, restore() {},
      beginPath() { line = []; },
      moveTo: (x, z) => line.push([[x, z]]),
      lineTo: (x, z) => line.at(-1).push([x, z]),
      setLineDash: ([, n]) => (apart = n),
      stroke() {
        for (const p of line)
          for (let i = 1, at = 0, next = 0; i < p.length; i++) {
            const [[a, b], [c, d]] = [p[i - 1], p[i]],
              l = Math.hypot(c - a, d - b);
            for (; next <= at + l; next += apart) found.push([a + ((c - a) * (next - at)) / l, b + ((d - b) * (next - at)) / l]);
            at += l;
          }
      },
    };
    paintFringe(ctx, [{ rings: wood }], "#000", rect);
    return found;
  };
  const inside = ([x, z], [a, b, w, d]) => x > a && x < a + w && z > b && z < b + d;
  const middle = [0.9, -0.2, 0.4, 0.4],
    [left, right] = [dots([-0.5, -0.5, 1.7, 2]), dots([0.8, -0.5, 1.7, 2])].map((list) =>
      list.filter((q) => inside(q, middle)).map((q) => q.map((n) => n.toFixed(6)).join()).sort());
  assert.ok(left.length > 10);
  assert.deepEqual(left, right);
  assert.deepEqual(dots([5, 5, 1, 1]), [], "nothing where no wood is");
});
