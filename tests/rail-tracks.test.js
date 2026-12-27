// Tracks, the land of railways and the small bridges that are painted on the ground.
import test from "node:test";
import assert from "node:assert/strict";
import {
  BED, beside, FINE, paintRailLand, paintTracks, railLand, SLEEPERS, stretches, tones,
} from "#engine/rail-tracks.js";
import { overpasses, runsOver } from "#engine/flat-bridges.js";

const UNIT = 150;
globalThis.DOMMatrix = class {
  scale(k) {
    this.k = k;
    return this;
  }
};
/** A canvas that remembers each stroke with its tone, width, dashes and lines. */
function recorder() {
  const strokes = [],
    fills = [];
  let lines = [],
    dash = [];
  const ctx = {
    lineDashOffset: 0,
    save() {}, restore() {}, closePath() {},
    beginPath: () => (lines = []),
    moveTo: (x, z) => lines.push([[x, z]]),
    lineTo: (x, z) => lines.at(-1).push([x, z]),
    setLineDash: (d) => (dash = d),
    createPattern: () => ({ grit: true, setTransform(m) { this.k = m.k; } }),
    stroke: () => strokes.push({
      tone: ctx.strokeStyle, metres: ctx.lineWidth * UNIT, dash, offset: ctx.lineDashOffset, lines,
    }),
    fill: (rule) => fills.push({ tone: ctx.fillStyle, rule, lines }),
  };
  return { ctx, strokes, fills };
}
const context = (width, height) => ({
  canvas: { width, height },
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  putImageData() {},
});
const box = (p) => [
  Math.min(...p.map(([x]) => x)), Math.max(...p.map(([x]) => x)),
  Math.min(...p.map(([, z]) => z)), Math.max(...p.map(([, z]) => z)),
];
const road = (kind, p, extra = {}) => ({ kind, p, w: 5, box: box(p), ...extra });
const paint = (tracks, fine, rect = [0, 0, 4, 4]) => {
  const { ctx, strokes } = recorder();
  paintTracks(ctx, tracks, { rect, unit: UNIT, scale: fine * UNIT, context });
  return strokes;
};
const line = road("rail", [[0, 1], [2, 1], [4, 1]]),
  next = road("rail", [[0, 1.03], [4, 1.03]]);

test("a track from far away is one line on its bed, at least as wide as a pixel shows", () => {
  const strokes = paint([line], 0.3);
  assert.equal(strokes.length, 2);
  assert.equal(strokes[0].tone, tones.far);
  assert.equal(strokes[0].metres, BED);
  assert.ok(strokes[1].metres > 2, "0.8 pixels");
  assert.ok(strokes.every(({ dash }) => !dash.length), "nothing is dashed");
});

test("a close-up shows two rails on sleepers, and no bed hides the next track", () => {
  const strokes = paint([line, next], 5);
  const beds = strokes.findIndex(({ tone }) => tone === tones.bed);
  assert.equal(strokes[beds].lines.length, 2, "both beds are one stroke, below all else");
  const sleepers = strokes.filter(({ tone }) => tone === tones.sleeper);
  assert.equal(sleepers.length, 2);
  for (const { dash, metres } of sleepers) {
    assert.deepEqual(dash.map((l) => +(l * UNIT).toFixed(6)), [SLEEPERS.long, SLEEPERS.gap]);
    assert.ok(metres > 2 && metres < 3, "sleepers are wider than long");
  }
  const rails = strokes.find(({ tone }) => tone === tones.rail);
  assert.equal(rails.lines.length, 4);
  assert.deepEqual(rails.dash, []);
  const gauge = (rails.lines[1][0][1] - rails.lines[0][0][1]) * UNIT;
  assert.ok(Math.abs(Math.abs(gauge) - 1.435) < 1e-6, `${gauge} m apart`);
  assert.ok(rails.metres <= 0.5, "a rail is a thin line");
});

test("sleepers that no pixel can tell apart become an even band", () => {
  const strokes = paint([line], (FINE.rails + FINE.sleepers) / 2);
  assert.ok(strokes.some(({ tone }) => tone === tones.band));
  assert.ok(!strokes.some(({ tone, dash }) => tone === tones.sleeper || dash.length));
});

test("sleepers stay where they are, whatever part of a track is painted", () => {
  const p = Array.from({ length: 41 }, (_, i) => [i * 0.5, 1]),
    long = road("rail", p);
  const phase = (rect) => {
    const { offset, dash, lines } = paint([long], 5, rect).find(({ tone }) => tone === tones.sleeper);
    const period = dash[0] + dash[1],
      from = (lines[0][0][0] - offset) / period; // where the pattern began, in sleepers
    return { whole: Math.abs(from - Math.round(from)), points: lines[0].length };
  };
  for (const x of [0, 3.3, 11.7]) {
    const { whole, points } = phase([x, 0, 2, 2]);
    assert.ok(whole < 1e-6, `at ${x}`);
    assert.ok(points < 8, `${points} points for four stretches`);
  }
  assert.deepEqual(stretches(p, [50, 0, 2, 2], 0.1), []);
});

test("a line beside another keeps its distance around a bend", () => {
  const bend = [[0, 0], [1, 0], [1.7, 0.7], [1.7, 1.7]];
  const off = beside(bend, 0.01);
  assert.equal(off.length, bend.length);
  const gap = (q, a, b) => {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    return Math.abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / Math.hypot(dx, dz);
  };
  for (let i = 1; i < bend.length; i++)
    for (const q of [off[i - 1], off[i]])
      assert.ok(Math.abs(gap(q, bend[i - 1], bend[i]) - 0.01) < 1e-9);
});

test("only an industrial area that tracks fill is land of a railway", () => {
  const ring = [[0, 0.95], [4, 0.95], [4, 1.05], [0, 1.05]],
    factory = [[0, 0], [4, 0], [4, 2], [0, 2]];
  const area = (kind, rings) => ({ kind, rings, box: box(rings[0]) });
  const yard = area("industrial", [ring]),
    works = area("industrial", [factory]),
    town = area("residential", [ring]),
    hole = area("industrial", [ring, [[0.1, 0.96], [3.9, 0.96], [3.9, 1.04], [0.1, 1.04]]]);
  const found = railLand([yard, works, town, hole], [line, next, road("minor", ring)], UNIT);
  assert.deepEqual([...found], [yard], "a siding leaves a factory as it is, and holes are not land");
  assert.equal(railLand([yard], [road("minor", line.p)], UNIT).size, 0);

  for (const [fine, grit] of [[0.3, 0], [5, 1]]) {
    const { ctx, fills } = recorder();
    paintRailLand(ctx, [yard, hole], { unit: UNIT, scale: fine * UNIT, context });
    assert.equal(fills.length, 1 + grit, "the stones show from close by only");
    assert.equal(fills[0].tone, tones.bed);
    assert.equal(fills[0].lines.length, 3);
    assert.ok(fills.every(({ rule }) => rule === "evenodd"));
  }
});

test("a flat bridge lies on top only where it leads over a road or a track", () => {
  const bridge = (p) => road("service", p, { bridge: true });
  const over = bridge([[1, 0], [1, 2]]),
    joined = bridge([[2, 1], [2, 2]]), // ends on the track
    alone = bridge([[3, 1.5], [3, 2]]),
    aboveDeck = bridge([[0.5, 3], [0.5, 4]]),
    overPath = bridge([[3.5, 3], [3.5, 4]]);
  const map = [
    line, over, joined, alone, aboveDeck, overPath,
    road("trunk", [[0, 3.5], [1, 3.5]], { bridge: true }), road("path", [[3, 3.5], [4, 3.5]]),
  ];
  assert.ok(runsOver(over, line));
  assert.ok(!runsOver(joined, line));
  assert.deepEqual([...overpasses(map.filter((r) => r.bridge && r.kind === "service"), map)], [over]);
});
