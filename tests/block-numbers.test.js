import assert from "node:assert/strict";
import { test } from "node:test";
import { DIGITS, addNumber, numberBlocks, numberQuads } from "../skills/town-diorama/engine/block-numbers.js";
import { facadeShader } from "../skills/town-diorama/engine/region-facades.js";

const UNIT = 150, VERTICAL = 1.65 / 150;
const block = (x, z, more = {}) => ({ type: 1, h: 40, style: 3, box: [x - 20, x + 20, z - 6, z + 6].map((n) => n / UNIT), ...more });

test("the blocks of an estate count from 101 on, row by row, and a lonely one has no number", () => {
  const [a, b, c, d] = [block(0, 0), block(50, 0), block(2, 45), block(52, 45)],
    far = [block(600, 0), block(650, 0)],
    others = [block(300, 0), block(100, 0, { type: 0 }), block(50, -45, { h: 12 }), block(0, -45, { known: {} })],
    numbers = numberBlocks([d, others[0], c, far[1], b, a, far[0], ...others.slice(1)], UNIT);
  assert.deepEqual([a, b, c, d].map((o) => numbers.get(o)), [101, 102, 103, 104]);
  assert.deepEqual(far.map((o) => numbers.get(o)), [101, 102], "another estate starts again");
  assert.ok(others.every((o) => !numbers.has(o)));
});

test("every digit is drawn within its box, and no two are the same", () => {
  assert.equal(new Set(DIGITS.map((o) => JSON.stringify(o))).size, 10);
  for (let digit = 0; digit < 10; digit++)
    for (const q of numberQuads(digit, 1, 2)) {
      // A pointed corner may reach out by half a stroke.
      for (const [x, y] of q) assert.ok(x > -0.2 && x < 1.2 && y > -0.08 && y < 2.08, `${digit}: ${x} ${y}`);
      const area = q.reduce((sum, [x, y], i) => { const [u, v] = q[(i + 1) % 4]; return sum + x * v - u * y; }, 0);
      assert.ok(area > 0, `${digit}: a piece looks into the wall`);
    }
});

test("a number reads from left to right, high up on the painted part of both end walls", () => {
  const side = (a, l, ux, uz, role) => ({ a: { x: a[0] / UNIT, y: a[1] / UNIT }, l: l / UNIT, ux, uz, nx: uz, nz: -ux, role }),
    // South and north, whoever looks at them has x to the right and to the left.
    sides = [side([10, 6], 10, -1, 0, 2), side([0, -6], 10, 1, 0, 2), side([10, -6], 12, 0, 1, 0)];
  for (const [look, from, to] of [[0, 0.24, 0.76], [1, 0, 0.44], [2, 0, 1], [3, 0, 0.5]]) {
    const batch = { position: [], index: [], push(x, y, z) { return this.position.push(x, y, z) / 3 - 1; } };
    addNumber(batch, {}, 102, { sides, foot: 0, top: 40 * VERTICAL, look, color: null }, { unit: UNIT, vertical: VERTICAL });
    const dots = Array.from({ length: batch.position.length / 3 }, (_, i) => [batch.position[3 * i] * UNIT, batch.position[3 * i + 1] / VERTICAL, batch.position[3 * i + 2] * UNIT]);
    for (const [z, way] of [[6, 1], [-6, -1]]) {
      const own = dots.filter((q) => Math.abs(q[2] - z) < 0.2),
        share = own.map(([x]) => (z > 0 ? 10 - x : x) / 10),
        foot = Math.min(...own.map(([, y]) => y)),
        xs = own.map(([x]) => x),
        // The foot of the 2 is the only one with a line all along it. The posts of the ones are half as wide.
        last = own.filter(([x, y]) => y < foot + 0.05 && (way > 0 ? Math.max(...xs) - x : x - Math.min(...xs)) < 0.05);
      assert.ok(own.length > 0 && Math.min(...share) >= from && Math.max(...share) <= to, `look ${look}`);
      assert.ok(last.length > 0, `look ${look}, z ${z}: the 2 comes last`);
      assert.ok(foot > 30 && Math.max(...own.map(([, y]) => y)) < 38.5);
    }
  }
  // Where the walls are painted, see facadeShader.
  for (const strip of ["facadeStrip(.24,.76,x,w)", "facadeStrip(-1.,.44,x,w)", "facadeStrip(-1.,.5,x,w),split)"]) assert.ok(facadeShader.includes(strip), strip);
});
