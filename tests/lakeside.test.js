import test from "node:test";
import assert from "node:assert/strict";
import { littoral, paintWater, rockTone, rockTop, surveyWater, waterDetail, waterTones } from "#engine/riverbanks.js";

const unit = 150,
  bounds = [-10, 10, -10, 10];
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const area = (kind, [x0, x1, z0, z1]) => ({
  kind, rings: [box(x0, x1, z0, z1)], box: [x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2],
});
const lake = () => area("water", [-3, 3, -1, 1]);
const mapOf = (...areas) => ({ areas, streams: [], roads: [] });
const inLake = (x, z) => Math.abs(x) < 3 && Math.abs(z) < 1;

/** Every painted path with its style, and whether the water clips it. */
function draw(map, options = {}) {
  const calls = [];
  let path = [], clipped = false;
  const ctx = {
    save() {}, restore() {}, closePath() {},
    beginPath: () => (path = []),
    moveTo: (...p) => path.push(p),
    lineTo: (...p) => path.push(p),
    arc() {}, ellipse() {},
    stroke: () => calls.push({ path, tone: ctx.strokeStyle, alpha: ctx.globalAlpha, clipped }),
    fill: () => calls.push({ path, tone: ctx.fillStyle, alpha: ctx.globalAlpha, clipped }),
    clip: () => (clipped = true),
  };
  paintWater(ctx, map, {
    areas: map.areas.filter((a) => a.kind === "water"), streams: [],
    rect: [-10, -10, 20, 20], scale: 127, unit, bounds, detailed: true, ...options,
  });
  return calls;
}
const linear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

test("the edge of the shelf is one line around the lake, in the water and clipped to it", () => {
  const map = mapOf(lake());
  const water = surveyWater(map, unit, bounds).areas.get(map.areas[0]);
  assert.ok(water.littoral.length > 200);
  water.littoral.forEach(([a, b, c, d], i) => {
    assert.ok(inLake(a, b) && inLake(c, d));
    // Pieces with gaps between them look like bars that float on the water. The round ends
    // of the line fill what is left at the corners of the lake.
    const [e, f] = water.littoral.at(i - 1).slice(2);
    assert.ok(Math.hypot(a - e, b - f) * unit < littoral[0]);
  });
  for (const view of [{}, { detailed: false, scale: 44.5 }]) {
    const shelf = draw(map, view).filter((c) => c.tone === littoral[1]);
    assert.equal(shelf.length, 1);
    assert.ok(shelf[0].clipped && shelf[0].alpha === littoral[2]);
  }
});

test("rocks stay on the shore, off courts, and below the water", () => {
  const map = mapOf(lake()), court = mapOf(lake(), area("pitch", [-3, 3, 1, 2]));
  const rocks = (m) => surveyWater(m, unit, bounds).areas.get(m.areas[0]).rocks;
  assert.ok(rocks(map).length > 5);
  for (const [x, z, r] of rocks(map)) {
    assert.ok(!inLake(x, z) && r * unit < 2);
    assert.ok(Math.max(Math.abs(x) - 3, Math.abs(z) - 1) * unit < 5);
  }
  assert.ok(!rocks(court).some(([x, z]) => Math.abs(x) < 3 && z > 1 && z < 2));
  const calls = draw(map);
  const at = calls.findIndex((c) => c.tone === rockTone[0]);
  assert.ok(at >= 0 && at < calls.findIndex((c) => c.tone === waterTones.deep));
});

test("ponds get neither shelf nor rocks", () => {
  const map = mapOf(area("water", [5, 5.3, 5, 5.3]));
  const { rocks, littoral: shelf } = surveyWater(map, unit, bounds).areas.get(map.areas[0]);
  assert.deepEqual([rocks, shelf], [[], []]);
});

test("the shelf still counts as water for the shader, and rocks do not", () => {
  const [r, , b] = linear(waterTones.deep).map((n, i) => n + (linear(littoral[1])[i] - n) * littoral[2]);
  assert.ok(b - r > 0.18, String(b - r));
  for (const [tone, alpha] of [rockTone, rockTop]) {
    const rock = linear(tone);
    assert.ok(rock[2] < rock[0]);
    // Nor as pavement, where flagstones were drawn on the boulders.
    assert.ok(rock[0] - rock[2] < 0.02 && alpha === 1, tone);
  }
});

test("deep water is clearly darker than its shallows", () => {
  const light = (hex) => linear(hex).reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
  assert.ok(light(waterTones.pool) < light(waterTones.deep));
  assert.ok(light(waterTones.deep) * 1.6 < light(waterTones.mid));
  assert.ok(light(waterTones.mid) < light(waterTones.shallow));
});

test("the glints add no branch to the shader", () => {
  assert.equal(waterDetail.match(/\bif\s*\(/g).length, 1);
});

test("a river has neither the shelf nor the boulders of a lake, and no embankment in a field or a wood", () => {
  const river = area("water", [-10, 10, -0.08, 0.08]), // 24 m wide
    course = { w: 15, p: [[-10, 0], [0, 0], [10, 0]], box: [-10.2, 10.2, -0.2, 0.2] };
  const { rocks, littoral: shelf, slopes } = surveyWater({ ...mapOf(river), streams: [course] }, unit, bounds).areas.get(river);
  assert.deepEqual([rocks, shelf], [[], []]);
  const pieces = (list) => list.flatMap(({ tones, crest }) => [...tones.flat(), ...crest]);
  assert.ok(pieces(slopes).some(([, z]) => z > 0.1) && pieces(slopes).some(([, z]) => z < -0.1));
  for (const kind of ["farmland", "wood"]) {
    const other = area("water", [-10, 10, -0.08, 0.08]),
      own = surveyWater(mapOf(other, area(kind, [-11, 11, 0, 2])), unit, bounds).areas.get(other);
    assert.ok(pieces(own.slopes).length > 20);
    assert.ok(!pieces(own.slopes).some(([, z]) => z > 0), kind);
    assert.ok(!own.meadow.some(([, z]) => z > 0), kind);
  }
});
