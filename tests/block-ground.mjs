// What one town's blocks of houses are painted with, from the real painting of region.js. Each town
// needs a process of its own.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example } from "./examples.mjs";
import { inkContext } from "./ink.mjs";

const UNIT = 150,
  STEP = 0.5; // metres of a pixel
globalThis.document = {
  createElement() {
    const canvas = { width: 1, height: 1 };
    return Object.assign(canvas, { getContext: () => inkContext(1, 1) });
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };

/** Whether a tone is that of plants: grass, crops or the straw of a vacant lot, but no soil, brick or stone. */
export const isGreen = (tone) => {
  const [r, g, b] = [tone >> 16, (tone >> 8) & 255, tone & 255];
  return g > b + 30 && g >= r - 8;
};
export async function painted(name) {
  registerTown(example(name));
  const { loadRegion, paintRegion } = await import("#engine/region.js"),
    { inside } = await import("#engine/block-paving.js"),
    { default: { bounds } } = await import("#town/region.json"),
    [x0, x1, z0, z1] = bounds,
    map = loadRegion(),
    wide = Math.round(((x1 - x0) * UNIT) / STEP),
    deep = Math.round(((z1 - z0) * UNIT) / STEP),
    ctx = inkContext(wide, deep);
  paintRegion(ctx, map, [x0, z0, x1 - x0, z1 - z0], true);
  return { map, inside, wide, deep, pixels: ctx.pixels, bounds, at: (n) => [x0 + (((n % wide) + 0.5) * STEP) / UNIT, z0 + ((Math.floor(n / wide) + 0.5) * STEP) / UNIT] };
}

const LARGE = 500; // square metres of a meadow on the wide ground of works, see works-ground.js
/**
 * Holds the blocks of a town: nothing in them is green that nobody planted. That is a garden, the strip
 * behind a garden wall, the bank of a stream or a shore, a car park with its islands or the lawn of an estate.
 * There are `least` gardens or more: a dense town may have no room for one.
 */
export async function hold(name, least = 0) {
  const { map, inside, wide, pixels, bounds, at } = await painted(name),
    { closer, signedArea } = await import("#engine/block-paving.js"),
    { blockGround, CEMENT, lotLand } = await import("#engine/block-ground.js"),
    { lotTones, plannedGardens } = await import("#engine/lot-surface.js"),
    { homePlots } = await import("#engine/home-plots.js"),
    { BANK, bankLayers, surveyWater } = await import("#engine/riverbanks.js"),
    ground = blockGround(map, UNIT),
    plots = homePlots(map, UNIT),
    gardens = plannedGardens(map);
  // A field as small as a lot is no farm: it was the grass between houses.
  const others = map.areas.filter(({ kind, rings }) => !lotLand[kind] && !(kind === "farmland" && Math.abs(signedArea(rings[0])) * UNIT ** 2 < 1500)),
    planted = [
      ...map.estates.map((o) => o.ring), ...map.ranges.map((o) => o.p), ...map.parks.flatMap((o) => o.ground),
      ...gardens.map((o) => o.p),
    ],
    // Shores but for the walls of quays, and how far their grass reaches, whose line wanders a little.
    shores = [...surveyWater(map, UNIT, bounds).areas.values()].flatMap((o) => o.shores.flatMap(({ points }) => points))
      .filter((q) => !map.quays.some(({ p }) => p.some((b, i) => i && closer(q, q, p[i - 1], b, 3 / UNIT)))),
    grown = Math.max(...bankLayers.map(([half, push]) => half + 1.5 * push)),
    within = (ring, q) => inside([ring], q),
    near = (p, q, metres) => p.some((b, i) => i && closer(q, q, p[i - 1], b, metres / UNIT));
  const meant = ([x, z]) =>
    others.some(({ box: b, rings }) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside(rings, [x, z])) ||
    planted.some((ring) => within(ring, [x, z])) ||
    plots.near([x, x, z, z]).some(({ bed }) => bed && within(bed, [x, z])) ||
    map.streams.some(({ p, w }) => near(p, [x, z], w / 2 + BANK + 0.5)) ||
    shores.some(([u, v]) => Math.hypot(u - x, v - z) * UNIT < grown);

  test(`nothing in the blocks of ${name} is green by accident`, () => {
    const stray = new Set();
    let green = 0,
      paved = 0;
    pixels.forEach((tone, n) => {
      const zone = ground.zoneAt(...at(n));
      if (!zone) return;
      if (!isGreen(tone)) return void paved++;
      green++;
      if (!meant(at(n))) stray.add(n);
    });
    assert.ok(paved > 10000 && green * STEP ** 2 > 20, `${green} green and ${paved} other pixels tell nothing`);
    const patches = [];
    for (const first of stray) {
      const patch = [first];
      stray.delete(first);
      for (const n of patch) for (const k of [n - 1, n + 1, n - wide, n + wide]) if (stray.delete(k)) patch.push(k);
      const size = patch.length * STEP ** 2,
        own = new Set(patch);
      // An outline may stray by a pixel or two. What is wider than that shows.
      if (!patch.some((n) => [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => own.has(n + i + j * wide)))) || (size > LARGE && ground.zoneAt(...at(first)).kind === "industrial")) continue;
      patches.push(`${size} m² of #${pixels[first].toString(16)} at ${at(first).map((v) => v.toFixed(3))}`);
    }
    assert.deepEqual(patches, []);
  });

  test(`the blocks of ${name} with yards of cement have no other paving`, () => {
    const pavers = new Set([lotLand.residential, lotLand.commercial, lotTones.court, lotTones.plaza, lotTones.paving, lotTones.walk].map((tone) => parseInt(tone.slice(1), 16)));
    let cement = 0,
      other = 0;
    pixels.forEach((tone, n) => {
      if (tone !== parseInt(CEMENT.slice(1), 16) && !pavers.has(tone)) return;
      if (ground.at(...at(n)) !== CEMENT || map.parks.some((o) => o.ground.some((p) => within(p, at(n))))) return;
      pavers.has(tone) ? other++ : cement++;
    });
    assert.ok(cement * STEP ** 2 > 1000 && other < cement / 400, `${cement} pixels of cement, ${other} of pavers`);
  });

  test(`the gardens of ${name} are whole, and nothing stands in them`, () => {
    assert.ok(gardens.length >= least, `${gardens.length} gardens`);
    for (const [i, { p }] of gardens.entries()) {
      const [long, deep] = [p[1], p[3]].map((q) => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) * UNIT),
        what = `garden ${i} of ${name}, ${long.toFixed(1)} by ${deep.toFixed(1)} m`,
        edges = p.map((a, k) => [a, p[(k + 1) % 4]]);
      assert.ok(deep > 3.49 && long >= deep - 0.01 && long * deep > 23.9, what);
      const clear = (ring) => !ring.some((q) => within(p, q)) && !within(ring, p[0]) && edges.every(([a, b]) => ring.every((c, k) => !closer(a, b, c, ring[(k + 1) % ring.length], 0.5 / UNIT)));
      for (const b of map.buildings) assert.ok(clear(b.p), `${what}: a building`);
      for (const o of gardens) assert.ok(o.p === p || clear(o.p), `${what}: another garden`);
      for (const o of map.roads) assert.ok(edges.every(([a, b]) => o.p.every((c, k) => !k || !closer(a, b, o.p[k - 1], c, (o.kind === "path" ? 1 : o.w / 2) / UNIT))), `${what}: a street`);
    }
  });
}
