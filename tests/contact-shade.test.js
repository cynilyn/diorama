// The shade at the foot of the regional buildings: its shape, its cost and its place.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paintContactShade, shadeLayers, shadeReach } from "#engine/contact-shade.js";

const UNIT = 150; // metres

/** A building with its outline in metres. */
const building = (h, ...p) => ({ h, p: p.map((q) => q.map((n) => n / UNIT)) });
const block = (x, z, w, d, h) => building(h, [x, z], [x + w, z], [x + w, z + d], [x, z + d]);

/** The strokes that shade the buildings, in metres. */
function paint(buildings, detailed = true) {
  const strokes = [];
  let path,
    depth = 0;
  const ctx = {
    save: () => depth++,
    restore: () => depth--,
    beginPath: () => (path = []),
    moveTo: (x, z) => path.push([[x * UNIT, z * UNIT]]),
    lineTo: (x, z) => path.at(-1).push([x * UNIT, z * UNIT]),
    closePath() {},
    stroke: () => strokes.push({ path, alpha: ctx.globalAlpha, half: (ctx.lineWidth * UNIT) / 2 }),
  };
  paintContactShade(ctx, buildings, { unit: UNIT, detailed });
  assert.equal(depth, 0, "The context is not restored");
  return strokes;
}
/** Distance to a closed outline. */
const distance = (p, x, z) =>
  Math.min(
    ...p.map(([a, b], i) => {
      const [c, d] = p[(i + 1) % p.length],
        dx = c - a,
        dz = d - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a + dx * t - x, b + dz * t - z);
    }),
  );
// A stroke covers a place once, however many of its outlines are near.
const shadeAt = (strokes, x, z) =>
  1 -
  strokes.reduce(
    (light, { path, alpha, half }) => light * (path.some((p) => distance(p, x, z) < half) ? 1 - alpha : 1),
    1,
  );

test("tall and broad buildings shade further, whichever way their outline runs", () => {
  const reach = (w, h) => shadeReach(block(0, 0, w, w, h), UNIT);
  assert(reach(30, 3) < reach(30, 15) && reach(30, 15) < reach(30, 60));
  assert(reach(4, 60) < reach(30, 60));
  const b = block(0, 0, 20, 30, 60);
  assert.equal(shadeReach({ ...b, p: [...b.p].reverse() }, UNIT).toFixed(6), shadeReach(b, UNIT).toFixed(6));
  const at = (h, w = 30) => shadeAt(paint([block(0, 0, w, w, h)]), w / 2, -4);
  assert.equal(at(3), 0);
  assert(at(25) > 0 && at(60) > at(25));
  assert(at(60, 4) < 0.05);
});

test("the shade follows the footprint and deepens towards the wall", () => {
  // An L: its notch is open ground.
  const strokes = paint([building(60, [0, 0], [60, 0], [60, 20], [20, 20], [20, 60], [0, 60])]);
  const steps = [0.5, 2, 4, 8, 12].map((off) => shadeAt(strokes, 40, 20 + off));
  for (let i = 1; i < steps.length; i++) assert(steps[i] < steps[i - 1], `${steps}`);
  assert.equal(steps.at(-1), 0);
  assert(steps[0] > 0.3 && steps[0] < 0.6, `${steps[0]}`);
  // No step between two layers is strong enough to show as a ring on paving.
  let last = shadeAt(strokes, 40, 32);
  for (let off = 11.9; off > 1.4; off -= 0.02) {
    const here = shadeAt(strokes, 40, 20 + off);
    assert(here - last < (off > 4 ? 0.044 : 0.06), `A step of ${(here - last).toFixed(2)} at ${off.toFixed(1)} m`);
    last = here;
  }
});

test("one stroke for each layer, so that neighbours do not add up", () => {
  const many = Array.from({ length: 50 }, (_, i) => block(i * 23, 0, 20, 20, 60));
  for (const detailed of [true, false]) {
    const strokes = paint(many, detailed);
    assert.equal(strokes.length, shadeLayers.filter((l) => detailed || l.far).length);
    // No more points than the footprints have.
    for (const { path } of strokes) assert.equal(path.flat().length, 50 * 4);
  }
});

test("bands of rows split the work and nothing else", () => {
  const many = Array.from({ length: 1500 }, (_, i) => block((i % 30) * 25, Math.floor(i / 30) * 25, 18, 18, 40)),
    rect = [-1, -1, 8, 11],
    strokes = [];
  let clip = null, path = [], box = null;
  const saved = [];
  const ctx = {
    canvas: { width: 640, height: 877 },
    save: () => saved.push(clip),
    restore: () => (clip = saved.pop()),
    beginPath: () => (path = []),
    rect: (...r) => (box = r),
    clip: () => (clip = box),
    moveTo: (x, z) => path.push([[x * UNIT, z * UNIT]]),
    lineTo: (x, z) => path.at(-1).push([x * UNIT, z * UNIT]),
    closePath() {},
    stroke: () => strokes.push({ path, clip, alpha: ctx.globalAlpha, half: (ctx.lineWidth * UNIT) / 2 }),
  };
  paintContactShade(ctx, many, { unit: UNIT, detailed: false, rect });
  assert.equal(saved.length, 0);
  // The bands follow each other on whole rows, from the first to the last.
  const bands = [...new Map(strokes.map(({ clip }) => [clip[1], clip])).values()].sort((a, b) => a[1] - b[1]);
  assert.equal(bands.length, 4);
  assert.equal(bands[0][1], -1);
  bands.forEach(([x, z, w, d], i) => {
    const end = ((z + d - rect[1]) / rect[3]) * 877;
    assert.ok(Math.abs(end - Math.round(end)) < 1e-6, `${end}`);
    assert.ok(Math.abs(z + d - (bands[i + 1]?.[1] ?? 10)) < 1e-9);
    assert.deepEqual([x, w], [-1, 8]);
  });
  // Each place is as dark as without them.
  const whole = paint(many, false);
  for (let n = 0; n < 60; n++) {
    const [x, z] = [(n * 37.7) % 700, (n * 91.3) % 1200],
      here = strokes.filter(({ clip }) => clip[1] * UNIT <= z && (clip[1] + clip[3]) * UNIT > z);
    assert.ok(Math.abs(shadeAt(here, x, z) - shadeAt(whole, x, z)) < 1e-9, `${x}, ${z}`);
  }
});

test("no shade is cut off at the edge of a tile", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  const margin = Number(source.match(/function bounded\(item, points, margin = ([\d.]+)\)/)[1]);
  assert(Math.max(...shadeLayers.map((l) => l.reach)) < margin * UNIT);
});

test("water, paving and roads are painted over the shade, and land below it", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("\nfunction paint("), source.indexOf("\nfunction texture("));
  const order = ["detail.area(", "paintRailLand(ctx", "paintContactShade(", "paintWater(", "paintStationPaving(", "of [streets, roads"].map(
    (text) => body.indexOf(text),
  );
  assert(order.every((n) => n > 0), `${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});
