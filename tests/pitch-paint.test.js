// Sports grounds, as they are painted where no model of them can stand.
import test from "node:test";
import assert from "node:assert/strict";
import { planPitches, sportOf } from "#engine/pitch-plan.js";

const { C, courtOn } = await import("#engine/neighborhood.js");
const { flatPen, paintPitches } = await import("#engine/pitch-paint.js");

const UNIT = 150,
  TURF = "#4f8f55";
const box = (p) => [
  Math.min(...p.map(([x]) => x)), Math.max(...p.map(([x]) => x)),
  Math.min(...p.map(([, z]) => z)), Math.max(...p.map(([, z]) => z)),
];
const pitch = (...rings) => ({ kind: "pitch", rings, box: box(rings[0]) });
/** A ground of `L` by `W` metres with round ends or as a rectangle, around a point in units. */
const oval = (x, z, L, W, n = 8) => [-1, 1].flatMap((side) => Array.from({ length: n + 1 }, (_, i) => {
  const t = Math.PI * (i / n - 0.5) + (side < 0 ? Math.PI : 0);
  return [x + (side * (L - W) / 2 + Math.cos(t) * W / 2) / UNIT, z + (Math.sin(t) * W / 2) / UNIT];
}));
const plain = (x, z, L, W) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [
  x + (u * L) / 2 / UNIT, z + (v * W) / 2 / UNIT]);
/** A canvas that remembers what is filled and stroked. */
function recorder() {
  const drawn = [];
  let path = [],
    clip = null;
  const stack = [];
  const ctx = {
    globalAlpha: 1,
    save: () => stack.push([clip, ctx.globalAlpha]),
    restore: () => ([clip, ctx.globalAlpha] = stack.pop()),
    transform() {}, closePath() {},
    beginPath: () => (path = []),
    moveTo: (x, z) => path.push([x, z]),
    lineTo: (x, z) => path.push([x, z]),
    clip: () => (clip = path),
    fill: () => drawn.push({ how: "fill", tone: ctx.fillStyle, alpha: ctx.globalAlpha, clip, path }),
    fillRect: () => drawn.push({ how: "mown", tone: ctx.fillStyle, alpha: ctx.globalAlpha, clip }),
    stroke: () => drawn.push({ how: "line", tone: ctx.strokeStyle, metres: ctx.lineWidth * UNIT, clip, path }),
  };
  return { ctx, drawn };
}
const paint = (areas, scale = 600, rect = [0, 0, 6, 6]) => {
  const { ctx, drawn } = recorder();
  paintPitches(ctx, { areas }, rect, scale, TURF);
  return drawn;
};
/** The lines on a lone ground of `L` by `W` metres, each as its extent [x0, x1, z0, z1] in metres from the middle. */
const linesOn = (L, W) =>
  paint([pitch(plain(3, 3, L, W))]).filter(({ how, tone }) => how === "line" && tone === white)
    .map(({ path }) => box(path).map((n) => (n - 3) * UNIT));
/** How many fields of football are painted, by their centre circles. */
const circles = (areas) => paint(areas).filter(({ how, path }) => how === "line" && path.length === 18).length;
const clay = `#${C.clay.getHexString()}`,
  white = `#${C.line.getHexString()}`;

test("a basketball court has its real size, or one basket where a whole one does not fit", () => {
  assert.deepEqual(courtOn(40, 25), { k: 1.1 });
  assert.deepEqual(courtOn(20, 15), { k: 1, deep: 14 });
  for (let L = 14; L <= 34; L += 0.5)
    for (let W = 10; W <= Math.min(L, 20); W += 0.5) {
      const { k, deep = 28 * k } = courtOn(L, W),
        [far, wide] = deep === 28 * k ? [L, W] : [W, L];
      assert.ok(k >= 0.8 && k <= 1.1 && 15 * k < wide && deep < far && deep > 9 * k, `${L} by ${W} m`);
    }
  // The arc of the three points is as far from the basket as it is on a real court.
  const arcs = (L, W) => linesOn(L, W).map(([x0, x1, z0, z1]) => [x1 - x0, z1 - z0].sort((a, b) => a - b))
    .filter(([narrow, wide]) => wide > 12.5 && narrow > 4.5 && narrow < 7);
  assert.equal(arcs(20, 15).length, 1);
  assert.equal(arcs(31, 17).length, 2);
  // And all of it lies on the ground.
  for (const [L, W] of [[20, 13], [18, 16], [31, 17]])
    assert.ok(linesOn(L, W).every(([x0, x1, z0, z1]) => x0 > -L / 2 && x1 < L / 2 && z0 > -W / 2 && z1 < W / 2), `${L} by ${W} m`);
});

test("a long and narrow court has a net, and none is larger than such courts are", () => {
  assert.deepEqual([[24, 11], [20, 12], [24, 13], [18, 11.6], [12, 6]].map(([L, W]) => sportOf(L, W, 1, 0.9)),
    ["small", "small", "basketball", "basketball", "small"]);
  const [x0, x1, z0, z1] = linesOn(26, 12).reduce((a, b) => a.map((n, i) => (i % 2 ? Math.max : Math.min)(n, b[i])));
  assert.deepEqual([x1 - x0, z1 - z0].map(Math.round), [16, 8]);
});

test("a ground with round ends is a running track, a plain quadrangle of that size a field", () => {
  const alone = (...p) => planPitches([pitch(...p)])[0];
  const track = alone(oval(3, 3, 177, 93));
  assert.ok(track.sport === "track" && track.track > 0.95);
  const rough = alone(oval(3, 3, 105, 62, 3));
  assert.ok(rough.sport === "track" && rough.track < 0.95, "drawn roughly, so it takes less of the ground");
  assert.equal(alone(plain(3, 3, 105, 68)).sport, "football");
  const [a, b, c, d] = plain(3, 3, 108, 72);
  assert.equal(alone([a, b, [c[0] - 0.08, c[1]], d]).sport, "football", "a skewed quadrangle has no round ends");
  // Half of the ground is missing on one side.
  assert.equal(alone([a, b, c, [3, d[1]], [3, 3], [a[0], 3]]).sport, "football");
  assert.equal(sportOf(226, 170, 0.82, 0), null, "the whole ground of a stadium");
  const stadium = planPitches([pitch(oval(3, 3, 177, 93)), pitch(oval(3, 3, 260, 180))]);
  assert.deepEqual(stadium.map(({ sport }) => sport), [null, "track"], "which has its track inside");
});

test("a track is painted as a ring of clay with lanes and a field on its turf", () => {
  const drawn = paint([pitch(oval(3, 3, 177, 93))]);
  const fills = drawn.filter(({ how, alpha }) => how === "fill" && alpha === 1);
  assert.deepEqual(fills.slice(0, 3).map(({ tone }) => tone), [TURF, clay, TURF]);
  const wide = ({ path }) => (Math.max(...path.map(([, z]) => z)) - Math.min(...path.map(([, z]) => z))) * UNIT;
  const band = (wide(fills[1]) - wide(fills[2])) / 2;
  assert.ok(band > 8 && band < 10, `${band} m of track`);
  const lines = drawn.filter(({ how }) => how === "line");
  assert.ok(lines.length >= 7 + 5, "lanes and the lines of a field");
  assert.ok(lines.every(({ tone, metres }) => tone === white && metres < 0.4));
  assert.ok(drawn.slice(1).every(({ clip }) => clip?.length), "all stays within the outline");
});

test("a mapped field inside a track is painted once, above it, whichever comes first", () => {
  const track = pitch(oval(3, 3, 177, 93), oval(3, 3, 150, 72)),
    field = pitch(plain(3, 3, 105, 66));
  for (const areas of [[track, field], [field, track]]) {
    const plan = planPitches(areas);
    assert.deepEqual(plan.map(({ sport }) => sport), ["track", "football"]);
    assert.ok(plan[0].holds[0] === plan[1] && !plan[1].skip, "the hole of the ring belongs to the track");
    assert.equal(circles(areas), 1);
  }
});

test("a field that would cover the lanes gives way to one between them, as does what is mapped twice", () => {
  const track = pitch(oval(3, 3, 147, 88)),
    wide = pitch(plain(3, 3, 110, 74)),
    twin = pitch(oval(3.001, 3, 147, 87)),
    court = pitch(plain(3, 3, 30, 17));
  const [first, second] = planPitches([wide, track]);
  assert.ok(second.skip && !first.holds.length);
  assert.equal(circles([wide, track]), 1, "that of the track");
  assert.deepEqual(planPitches([track, twin]).map(({ skip }) => skip), [false, true]);
  const verge = [pitch(plain(3, 3, 105, 68)), pitch(plain(3, 3, 96, 60))]; // the same field without its verge
  assert.deepEqual(planPitches(verge).map(({ skip }) => skip), [false, true]);
  const small = planPitches([track, court])[1];
  assert.ok(!small.skip && small.sport === "basketball", "a court on the turf stays");
});

test("no paint is taken for water by the shader, and thin lines are left out from afar", () => {
  const grounds = [
    pitch(oval(1, 1, 177, 93)), pitch(plain(3, 1, 105, 68)), pitch(plain(4.5, 1, 90, 80)),
    pitch(plain(1, 3, 36, 18)), pitch(plain(2, 3, 28, 15)), pitch(plain(3, 3, 60, 36)), pitch(plain(4, 3, 14, 8)),
  ];
  const drawn = paint(grounds);
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  for (const { tone } of drawn) {
    const [r, , b] = rgb(tone);
    assert.ok(b ** 2.2 - r ** 2.2 < 0.05, tone);
  }
  assert.ok(drawn.some(({ how, tone }) => how === "line" && tone === white));
  assert.equal(paint(grounds, 20).filter(({ how, metres }) => how === "line" && metres < 0.3).length, 0);
  assert.ok(paint(grounds, 20).some(({ tone }) => tone === clay), "the track itself stays");
});

test("a ground of no known sport keeps the stripes of its last cut, others are left alone", () => {
  const stadium = paint([pitch(oval(3, 3, 300, 200))]);
  assert.ok(stadium.filter(({ how, alpha, clip }) => how === "mown" && alpha < 0.2 && clip).length > 4);
  assert.equal(paint([{ ...pitch(plain(3, 3, 105, 68)), kind: "playground" }]).length, 0);
  assert.equal(paint([pitch(plain(3, 3, 105, 68))], 600, [5, 5, 1, 1]).length, 0, "out of the picture");
});

test("a baseball field fills its fan, and a ballpark in parts gets no second one", () => {
  // A quarter of a circle, with the home plate in its corner.
  const fan = (x, z, r) => [[x, z], ...Array.from({ length: 13 }, (_, i) => [
    x + (r * Math.cos((i * Math.PI) / 24)) / UNIT, z + (r * Math.sin((i * Math.PI) / 24)) / UNIT])];
  const [field] = planPitches([pitch(fan(3, 3, 110))]);
  assert.equal(field.sport, "baseball");
  const { x, z, c, s, a } = field.fit,
    k = 7 / UNIT - a; // the plate, from the middle of the plot
  const home = [x + k * c - k * s, z + k * s + k * c];
  assert.ok(Math.hypot(home[0] - 3, home[1] - 3) * UNIT < 25, `the plate at ${home}`);
  assert.ok(2 * a * UNIT - 9 > 80, "it takes most of the ground");
  const outfield = pitch([[0, 0.35], [0.42, 0.35], [0.42, 0], [0.7, 0], [0.7, 0.65], [0, 0.65]].map(([u, v]) => [2 + u, 2 + v])),
    infield = pitch(plain(2.2, 2.17, 26, 26));
  assert.deepEqual(planPitches([outfield, infield]).map(({ sport }) => sport), [null, null]);
  // Without the infield it is no more than an L, whatever else lies in its corner.
  const court = pitch(plain(2.2, 2.17, 31, 19)),
    [yard, other] = planPitches([outfield, court]);
  assert.ok(yard.sport === "football" && yard.fit && other.sport === "basketball");
  // The bowl of a stadium shows the field inside it.
  const bowl = planPitches([pitch(oval(3, 3, 196, 184)), pitch(plain(3, 3, 104, 68))]);
  assert.deepEqual(bowl.map(({ sport }) => sport), [null, "football"]);
});

test("a field finds its place in a ground that is wide on one side only", () => {
  const ground = [[0, 0], [1, 0], [1, 0.6], [0.5, 0.6], [0.35, 0.15], [0, 0.15]].map(([u, v]) => [2 + u, 2 + v]);
  const [{ sport, fit }] = planPitches([pitch(ground)]);
  assert.equal(sport, "football");
  assert.ok(fit && fit.x > 2.5 && 2 * fit.b * UNIT > 40, JSON.stringify(fit));
});
test("every sport has a ground of its own tone, and none turns to the clay of what would be water", () => {
  const tones = {};
  for (const sport of ["soccer", "tennis", "basketball", "badminton", "volleyball", "jokgu", "gateball", "running", "skateboard", "baseball"]) {
    const drawn = paint([{ ...pitch(plain(3, 3, 70, 60)), sport }]).filter(({ how }) => how === "fill");
    assert.ok(drawn.every(({ tone }) => tone !== "#a8674a"), `${sport}: ${drawn.map(({ tone }) => tone)}`);
    tones[sport] = drawn[0].tone;
  }
  assert.equal(tones.soccer, TURF);
  for (const sport of ["tennis", "basketball", "running", "skateboard"]) assert.notEqual(tones[sport], TURF);
});

test("the pen turns like that of the models and leaves out what stands up", () => {
  const { ctx, drawn } = recorder();
  const pen = flatPen(ctx, { x: 1, z: 1, c: 0, s: 1 }, 600, TURF).move(15, 0, Math.PI / 2);
  pen.box(0, 0, 1, 1, 0, 2, C.line);
  pen.bar([0, 0, 0], [1, 1, 1], 0.1, C.line);
  assert.equal(drawn.length, 0);
  const [u, v] = pen.at(15, 0);
  assert.ok(Math.abs(u - 0.9) < 1e-9 && Math.abs(v - 1.1) < 1e-9, `${u}, ${v}`);
});
