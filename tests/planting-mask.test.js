import assert from "node:assert/strict";
import test from "node:test";
import { plantingMask } from "#engine/planting-mask.js";

const unit = 150,
  m = 1 / unit;
/** As much of a canvas as the mask needs, with hard edges: even-odd fills, rectangles and strokes of round lines. */
function context(wide, deep) {
  const data = new Uint8ClampedArray(wide * deep * 4);
  let kx, kz, dx, dz, path = [], clip = () => true;
  const kept = [],
    within = (list, x, z) => list.reduce((odd, p) => p.reduce((o, [a, b], i) => {
      const [c, d] = p[(i + 1) % p.length];
      return b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a ? !o : o;
    }, odd), false);
  const paint = (tone, meets) => {
    const [r, g, b] = [1, 2, 3].map((i) => parseInt(tone[i], 16) * 17);
    for (let j = 0; j < deep; j++) for (let i = 0; i < wide; i++)
      if (meets((i + 0.5 - dx) / kx, (j + 0.5 - dz) / kz)) {
        if (clip((i + 0.5 - dx) / kx, (j + 0.5 - dz) / kz)) data.set([r, g, b, 255], (j * wide + i) * 4);
      }
  };
  const ctx = {
    canvas: { width: wide, height: deep },
    setTransform: (a, _b, _c, d, e, f) => ([kx, kz, dx, dz] = [a, d, e, f]),
    beginPath: () => (path = []), closePath() {},
    moveTo: (x, z) => path.push([[x, z]]),
    lineTo: (x, z) => (path.length ? path.at(-1).push([x, z]) : path.push([[x, z]])),
    fill: (rule) => paint(ctx.fillStyle, (x, z) => (rule === "nonzero" ? path.some((p) => within([p], x, z)) : within(path, x, z))),
    // Only for circles, one path each.
    arc: (u, v, r) => (path[path.length - 1] = Array.from({ length: 24 }, (_, i) => [u + r * Math.cos((i * Math.PI) / 12), v + r * Math.sin((i * Math.PI) / 12)])),
    save: () => kept.push(clip), restore: () => (clip = kept.pop()),
    clip: () => { const [own, before] = [path, clip]; clip = (x, z) => before(x, z) && within(own, x, z); },
    fillRect: (x0, z0, w, d) => paint(ctx.fillStyle, (x, z) => x >= x0 && x < x0 + w && z >= z0 && z < z0 + d),
    stroke: () => paint(ctx.strokeStyle, (x, z) => path.some((p) => p.some(([a, b], i) => {
      if (!i) return false;
      const [c, d] = p[i - 1], [u, v] = [c - a, d - b], t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
      return Math.hypot(a + u * t - x, b + v * t - z) < ctx.lineWidth / 2;
    }))),
    getImageData: () => ({ data }),
  };
  return ctx;
}
const box = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map((p) => p.map((n) => n * m));
const town = (areas, more = {}) => ({ areas, roads: [], streams: [], buildings: [], parks: [], estates: [], fuel: [], ranges: [], golf: { list: [] }, ...more });
const mask = (map, half = 2) => {
  const cover = plantingMask(map, [], { context, unit, bounds: [-half, half, -half, half] });
  return (x, z) => cover(x * m, z * m);
};
// Turned and with five corners, so that it is no pocket park.
const PARK = [[3, 40], [31, 52], [40, 80], [15, 92], [-6, 70]].map((p) => p.map((n) => n * m));

test("nothing grows by chance on the paving beside a park", () => {
  const at = mask(town([{ kind: "park", rings: [PARK] }])),
    distance = (x, z) => Math.min(...PARK.map(([a, b], i) => {
      const [c, d] = PARK[(i + 1) % PARK.length], [u, v] = [(c - a) * unit, (d - b) * unit],
        t = Math.max(0, Math.min(1, ((x - a * unit) * u + (z - b * unit) * v) / (u * u + v * v)));
      return Math.hypot(a * unit + u * t - x, b * unit + v * t - z);
    }));
  let green = 0;
  for (let x = -40; x < 70; x += 0.7) for (let z = 10; z < 120; z += 0.7) if (at(x, z)[1] > 0) {
    const within = PARK.reduce((o, [a, b], i) => {
      const [c, d] = PARK[(i + 1) % PARK.length];
      return b * unit > z !== d * unit > z && x < ((c - a) * unit * (z - b * unit)) / ((d - b) * unit) + a * unit ? !o : o;
    }, false);
    assert(within || distance(x, z) < 1.8, `${x.toFixed(1)}, ${z.toFixed(1)} is ${distance(x, z).toFixed(1)} m off`);
    green++;
  }
  assert(green > 2000);
});

test("small parks, which are laid out plant by plant, and all that is built stay bare", () => {
  const at = mask(town([{ kind: "park", rings: [box(20, 20, 16, 10)] }, { kind: "wood", rings: [box(-200, -200, 150, 150)] }], {
    roads: [{ p: [[-200 * m, -100 * m], [-60 * m, -100 * m]], w: 8, kind: "minor" }, { p: [[-200 * m, -160 * m], [-60 * m, -160 * m]], w: 2, kind: "path" }],
    buildings: [{ p: box(-150, -190, 10, 10) }],
  }));
  assert.deepEqual(at(28, 25), [0, 0, 0]);
  assert.deepEqual(at(-120, -125), [1, 0, 0]);
  assert.deepEqual(at(-120, -100), [0, 0, 0]);
  // The large trees of the wood step back from the street, and bushes grow before them.
  for (const z of [-111, -89]) assert.deepEqual(at(-120, z), [0, 0, 1]);
  for (const z of [-114, -86, -160]) assert.deepEqual(at(-120, z), [1, 0, 0]);
  assert.deepEqual(at(-145, -185), [0, 0, 0]);
  assert.deepEqual(at(290, 290), [0, 0, 0]);
});

test("a lawn comes as close to a street as the bushes of a wood, whose trees keep further off, but close to a lane", () => {
  const at = (kind, road) => mask(town([{ kind, rings: [box(-250, -100, 500, 200).with(0, [-240 * m, -110 * m])] }], { roads: [{ p: [[-280 * m, 0], [280 * m, 0]], w: 8, kind: road }] })),
    [wood, grass] = ["wood", "grass"].map((kind) => at(kind, "tertiary")),
    lane = at("wood", "service");
  for (const z of [-11, 11]) {
    assert.deepEqual(wood(20, z), [0, 0, 1]);
    assert(grass(20, z)[1] > 0);
  }
  assert(lane(20, 11)[0] === 1 && lane(20, 6)[0] === 0);
  assert(wood(20, 22)[0] === 1 && grass(20, 7)[1] === 0 && wood(20, 7)[2] === 0);
});

test("a large town keeps to its budget of pixels", () => {
  for (const [x, z] of [[20, 15], [40, 40]]) {
    let size = 0;
    plantingMask(town([]), [], { context: (w, d) => ((size = w * d), context(1, 1)), unit, bounds: [-x, x, -z, z] });
    assert(size < 1.51e6 && size > 1e6, `${size}`);
  }
});
