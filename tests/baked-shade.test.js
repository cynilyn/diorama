// The colour and direction of the baked contact shade, composited as a canvas would.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lean, paintContactShade, shadeLayers } from "#engine/contact-shade.js";

const UNIT = 150; // metres
const GROUND = [217, 216, 189];
const block = (x, z, w, d, h = 60) => ({
  h,
  p: [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map((q) => q.map((n) => n / UNIT)),
});
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luma = ([r, g, b]) => r * 0.2126 + g * 0.7152 + b * 0.0722;

function paint(buildings, detailed = true) {
  const strokes = [];
  let path;
  const ctx = {
    save() {},
    restore() {},
    closePath() {},
    beginPath: () => (path = []),
    moveTo: (x, z) => path.push([[x * UNIT, z * UNIT]]),
    lineTo: (x, z) => path.at(-1).push([x * UNIT, z * UNIT]),
    stroke: () =>
      strokes.push({ path, tone: rgb(ctx.strokeStyle), alpha: ctx.globalAlpha, half: (ctx.lineWidth * UNIT) / 2 }),
  };
  paintContactShade(ctx, buildings, { unit: UNIT, detailed });
  return strokes;
}
/** Distance to a closed outline. */
const distance = (p, x, z) =>
  Math.min(
    ...p.map(([a, b], i) => {
      const [c, d] = p[(i + 1) % p.length],
        dx = c - a,
        dz = d - b,
        t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(a + dx * t - x, b + dz * t - z);
    }),
  );
const colorAt = (strokes, x, z) =>
  strokes.reduce(
    (c, { path, tone, alpha, half }) =>
      path.some((p) => distance(p, x, z) < half) ? c.map((v, i) => v + (tone[i] - v) * alpha) : c,
    GROUND,
  );

test("the shade leans away from the sun of the map", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/stage.js", import.meta.url), "utf8");
  const [x, , z] = source.match(/sun\.position\.set\(([^)]+)\)/)[1].split(",").map(Number);
  const length = Math.hypot(x, z);
  assert(Math.abs(lean[0] + x / length) < 0.01 && Math.abs(lean[1] + z / length) < 0.01);
});

test("shaded walls are darker and cooler than sunlit ones, near and far", () => {
  for (const detailed of [true, false]) {
    const strokes = paint([block(0, 0, 40, 40)], detailed);
    // The foot itself is finer than a pixel of the overview.
    for (const off of detailed ? [0.5, 2, 4] : [2, 4]) {
      const pairs = [
        [colorAt(strokes, 40 + off, 20), colorAt(strokes, -off, 20)],
        [colorAt(strokes, 20, -off), colorAt(strokes, 20, 40 + off)],
      ];
      for (const [shaded, lit] of pairs) {
        assert(luma(shaded) < luma(lit) - 5, `${off} m: ${luma(shaded)} ${luma(lit)}`);
        assert(shaded[2] / shaded[0] > lit[2] / lit[0], `${off} m is not cooler`);
      }
    }
    // Wide enough to read from the neighbourhood, and gone in the open.
    assert(luma(colorAt(strokes, 44, 20)) < luma(GROUND) * 0.85);
    assert.deepEqual(colorAt(strokes, 55, 20), GROUND);
  }
});

test("dense alleys stay clear of black", () => {
  const strokes = paint([block(0, 0, 40, 40), block(43, 0, 40, 40), block(0, -43, 40, 40)]);
  for (const [x, z] of [[41.5, 20], [40.2, 20], [20, -1.5], [41.5, -1.5]])
    assert(luma(colorAt(strokes, x, z)) > luma(GROUND) * 0.5);
});

test("no wall of any direction leaves a bare gap at its foot", () => {
  for (const { reach, shift } of shadeLayers) assert(Math.abs(shift) <= reach);
});

test("leaning shade fits in the margin of the tiles", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  const margin = Number(source.match(/function bounded\(item, points, margin = ([\d.]+)\)/)[1]);
  assert(Math.max(...shadeLayers.map((l) => l.reach + Math.abs(l.shift))) < margin * UNIT);
});

test("the paint is deterministic, bounded and leaves the footprints alone", () => {
  const buildings = [block(0, 0, 40, 40), block(60, 0, 20, 30, 15)];
  const before = structuredClone(buildings);
  assert.deepEqual(paint(buildings), paint(buildings));
  assert.deepEqual(buildings, before);
  assert(paint(buildings).length <= 17 && paint(buildings, false).length <= 4);
});
