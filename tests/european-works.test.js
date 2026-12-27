// The roofs over the works of an old European town.
import test from "node:test";
import assert from "node:assert/strict";
import { Color } from "three";
import { worksRoof } from "#engine/european-works.js";

const wall = new Color("#9a4f38"),
  n = (k) => (Math.abs(Math.sin(k * 12.9898)) * 43758.5453) % 1,
  roof = (s, t, compact = false) => worksRoof({ s0: -s / 2, s1: s / 2, t0: -t / 2, t1: t / 2 }, { wall, n, compact }),
  sum = (a, b) => a.reduce((total, x, k) => total + x * b[k], 0);
function normal([a, b, c]) {
  const [u, v] = [b, c].map((p) => p.map((x, k) => x - a[k]));
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

test("every face is flat, has a size and stays over its hall", () => {
  for (const [s, t] of [[50, 14], [14, 50], [96, 22], [22, 96], [9, 8], [30, 30]])
    for (const compact of [false, true])
      for (const { points, out, color } of roof(s, t, compact)) {
        const across = normal(points),
          long = Math.hypot(...across);
        assert.ok(long > 1e-6 && color.isColor, `${s} x ${t}`);
        assert.ok(Math.abs(sum(across, out)) > 1e-6, "its outer side can be told");
        for (const p of points) {
          assert.ok(Math.abs(sum(across, p.map((x, k) => x - points[0][k]))) / long < 1e-6, "flat");
          assert.ok(Math.abs(p[0]) <= s / 2 + 0.6 && Math.abs(p[1]) <= t / 2 + 0.6, `${p}`);
        }
      }
});

test("a narrow hall has one ridge along it and a wide one the teeth of a saw across it", () => {
  const top = (faces) => Math.max(...faces.flatMap(({ points }) => points.map(([, , h]) => h))),
    panes = (faces) => faces.filter(({ out, code }) => code && Math.abs(out[2]) < 0.1).length;
  assert.ok(top(roof(50, 14)) > 4 && panes(roof(50, 14)) <= 2);
  assert.ok(top(roof(96, 22)) < 3 && panes(roof(96, 22)) > 30);
  assert.ok(roof(96, 22, true).length < roof(96, 22).length / 2, "less of it from afar");
  // Turned by a right angle, it is the same roof.
  assert.equal(roof(22, 96).length, roof(96, 22).length);
});
