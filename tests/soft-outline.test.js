import test from "node:test";
import assert from "node:assert/strict";
import { softOutlines } from "#engine/soft-outline.js";

const areaOf = (ring) => ring.reduce((sum, [x, y], k) => {
  const [u, v] = ring[(k + 1) % ring.length];
  return sum + (x * v - u * y) / 2;
}, 0);
const all = [-20, 40, -20, 40];

test("a straight border stays where it is, and corners are round", () => {
  const [ring, ...more] = softOutlines((i, j) => i >= 0 && i < 12 && j >= 0 && j < 8, all);
  assert.equal(more.length, 0);
  for (const at of [0, 12]) assert.ok(ring.filter(([x]) => Math.abs(x - at) < 1e-9).length >= 2, `x = ${at}`);
  for (const at of [0, 8]) assert.ok(ring.filter(([, y]) => Math.abs(y - at) < 1e-9).length >= 2, `y = ${at}`);
  assert.ok(ring.every(([x, y]) => Math.hypot(Math.min(x, 12 - x), Math.min(y, 8 - y)) > 0.2), "a sharp corner");
  assert.ok(areaOf(ring) > 0.97 * 96 && areaOf(ring) < 96);
  assert.ok(ring.length < 40, "no points along the straight");
});

test("a slanting border has no steps", () => {
  for (const slope of [1, 0.5, 0.3]) {
    const [ring] = softOutlines((i, j) => i >= 0 && i < 30 && j < 0 && j >= -20 + Math.floor(i * slope), all);
    // How far the border strays from its own line, away from the ends. Cells stray by up to one.
    const along = ring.flatMap(([x, y], k) => {
      const [u, v] = ring[(k + 1) % ring.length];
      return Array.from({ length: 50 }, (_, n) => [x + ((u - x) * n) / 50, y + ((v - y) * n) / 50]);
    });
    const line = along.filter(([x, y]) => x > 5 && x < 16 && y < -2).map(([x, y]) => y - x * slope),
      strays = Math.max(...line) - Math.min(...line);
    assert.ok(line.length > 1 && strays < 0.45, `slope ${slope}: ${strays}`);
  }
});

test("holes turn the other way and are kept, small patches are not", () => {
  const block = (i, j) => i >= 0 && i < 10 && j >= 0 && j < 10 && !(i === 5 && j === 5),
    speck = (i, j) => i === 20 && j === 20;
  const areas = softOutlines((i, j) => block(i, j) || speck(i, j), all, 4).map(areaOf);
  assert.deepEqual(areas.map(Math.sign).sort(), [-1, 1]);
  assert.equal(softOutlines((i, j) => block(i, j) || speck(i, j), all).length, 3);
});

test("cells that touch at a corner stay apart, and the range ends the patch", () => {
  assert.equal(softOutlines((i, j) => (i === 0 && j === 0) || (i === 1 && j === 1), all).length, 2);
  const [ring] = softOutlines(() => true, [3, 8, -2, 4]);
  assert.deepEqual([0, 1].map((k) => [Math.min(...ring.map((q) => q[k])), Math.max(...ring.map((q) => q[k]))]), [[3, 9], [-2, 5]]);
  assert.equal(softOutlines(() => false, all).length, 0);
});
