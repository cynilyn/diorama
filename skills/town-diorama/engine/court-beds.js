import { Color } from "three";
import { addTurned } from "./bars.js";
import { boxOf, inside } from "./block-paving.js";

// The planted beds that neighbours share: a tree in a curved lawn with a rim of stone or brick, low plants under it and now
// and then a boulder. They lie in the open ground of a block, where it is widest, and stand on a slope with a level top.
// Lengths are in metres, points in map units.

const SIZES = [[4.6, 2.7], [3.6, 2.5], [2.9, 2.2], [2.1, 1.8], [1.45, 1.2]], // halves of the length and the width, the largest that fits comes first
  STEP = 4, // between the places that are tried
  APART = [15, 11], // between two beds, and beside one of the smallest
  WAY = 1.1, // left free around them
  FALL = [0.35, 1.1], // of the ground under one, beyond which its rim is a wall of stones, and at most
  RIM = 0.26, // its width
  HIGH = 0.3; // above the highest ground beside it
const paint = (...list) => list.map((hex) => new Color(hex));
const rims = { stone: "#c3bcae", brick: "#a8694e", block: "#aaa79f" },
  turf = "#5c8a41";
const C = {
  rim: Object.fromEntries(Object.entries(rims).map(([k, hex]) => [k, new Color(hex)])), turf: new Color(turf),
  leaf: paint("#4a7a3a", "#5f8a3e", "#3f6f3d", "#6f9444"), bloom: paint("#d9798c", "#e6c04f", "#e9e4da", "#b684c2", "#dd8a5a"), rock: paint("#9a978f", "#8a8881", "#aaa59a"),
};
const hash = (x, z, salt) => {
  const n = Math.sin(x * 127.31 + z * 311.77 + salt * 53.13) * 43758.5453;
  return n - Math.floor(n);
};
const pick = (tones, n) => tones[Math.floor(n * tones.length) % tones.length];
/** The place `s` metres along a bed and `t` across. */
const spot = ({ x, z, u, v }, unit, s, t) => [x + (u * s - v * t) / unit, z + (v * s + u * t) / unit];
/** The outline of a bed with `n` corners, `inset` metres within its edge. One side of a long bed bends inwards. */
export function outlineOf(bed, unit, n, inset = 0) {
  const [a, b] = bed.half.map((h) => h - inset);
  return Array.from({ length: n }, (_, i) => {
    const turn = (2 * Math.PI * i) / n,
      [c, s] = [Math.cos(turn), Math.sin(turn)],
      // Fuller than an ellipse, so that the ends are round and not pointed.
      full = 1 / Math.pow(Math.abs(c) ** 2.6 + Math.abs(s) ** 2.6, 1 / 2.6);
    return spot(bed, unit, a * c * full, s > 0 ? b * s * full * (1 - bed.bend * s * (1 - (c * full) ** 2)) : b * s * full);
  });
}

/**
 * Pure. Where they lie within `rects` of [x0, x1, z0, z1], as { x, z, u, v, half, bend, level, fall, rim, tree }. `free(x, z, metres)`
 * tells where nobody walks or drives and nothing stands, `along(x, z)` the direction of the houses there. `level` is the height of the top in map units.
 * As it takes long to ask `free`, `houses`, a list of outlines, and `ways`, a list of { p, half } with their half width in metres, rule out most places first.
 */
export function planCourtBeds(rects, { unit, vertical, ground, free, along = () => [1, 0], houses = [], ways = [] }) {
  const places = new Map(),
    step = STEP / unit,
    room = (SIZES.at(-1)[1] + WAY) / unit;
  for (const [x0, x1, z0, z1] of rects)
    for (let i = Math.ceil(x0 / step); i * step < x1; i++) for (let j = Math.ceil(z0 / step); j * step < z1; j++)
      places.set(i * 65536 + j, [(i + 0.5 * hash(i, j, 1)) * step, (j + 0.5 * hash(i, j, 2)) * step]);
  /** Rules out what is within `r` of the lines through `p`. */
  function rule(p, r) {
    for (let k = 1; k < p.length; k++) {
      const [[a, b], [c, d]] = [p[k - 1], p[k]],
        [u, v] = [c - a, d - b],
        l = u * u + v * v || 1;
      for (let i = Math.floor((Math.min(a, c) - r) / step) - 1; i * step < Math.max(a, c) + r; i++) for (let j = Math.floor((Math.min(b, d) - r) / step) - 1; j * step < Math.max(b, d) + r; j++) {
        const q = places.get(i * 65536 + j);
        if (!q) continue;
        const t = Math.max(0, Math.min(1, ((q[0] - a) * u + (q[1] - b) * v) / l));
        if ((a + u * t - q[0]) ** 2 + (b + v * t - q[1]) ** 2 < r * r) places.delete(i * 65536 + j);
      }
    }
  }
  for (const p of houses) {
    rule([...p, p[0]], room);
    const [x0, x1, z0, z1] = boxOf(p);
    for (let i = Math.floor(x0 / step) - 1; i * step < x1; i++) for (let j = Math.floor(z0 / step) - 1; j * step < z1; j++) {
      const q = places.get(i * 65536 + j);
      if (q && inside([p], q)) places.delete(i * 65536 + j);
    }
  }
  for (const { p, half } of ways) rule(p, room + half / unit);
  for (const [key, [x, z]] of places) if (!free(x, z, SIZES.at(-1)[1] + WAY)) places.delete(key);
  const list = [];
  for (const half of SIZES)
    for (const [key, [x, z]] of places) {
      if (list.some((o) => Math.hypot(o.x - x, o.z - z) * unit < APART[half === SIZES.at(-1) ? 1 : 0]) || !free(x, z, half[1] + WAY)) continue;
      const [u, v] = along(x, z),
        bed = [[u, v], [-v, u]].map(([a, b]) => ({ x, z, u: a, v: b, half, bend: 0 }))
          .find((o) => [-1, 1].every((k) => free(...spot(o, unit, k * (half[0] - half[1]), 0), half[1] + WAY)));
      if (!bed) continue;
      places.delete(key);
      const heights = outlineOf(bed, unit, 10).map((q) => ground(...q)),
        fall = (Math.max(...heights) - Math.min(...heights)) / vertical,
        own = hash(x, z, 4);
      if (fall > FALL[1]) continue;
      list.push({
        ...bed, fall, level: Math.max(...heights) + HIGH * vertical,
        bend: half[0] > 3 ? 0.28 : 0, rim: fall > FALL[0] ? "block" : own < 0.45 ? "brick" : "stone",
        tree: { at: spot(bed, unit, half[0] > 3 ? (own - 0.5) * half[0] * 0.8 : 0, -0.25 * half[1]), r: (half[0] > 2 ? 2 + 1.5 * hash(x, z, 5) : 1.4 + 0.5 * hash(x, z, 5)) / unit, pine: hash(x, z, 6) < 0.3 },
      });
    }
  return list;
}

/** Paints them for the view from afar. */
export function paintCourtBeds(ctx, beds, unit) {
  for (const bed of beds)
    for (const [inset, tone] of [[0, rims[bed.rim]], [RIM + 0.1, turf]]) {
      ctx.beginPath();
      outlineOf(bed, unit, 20, inset).forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
      ctx.closePath();
      ctx.fillStyle = tone;
      ctx.fill();
    }
}

/** Draws `beds` into a `batch` of region.js and adds their low plants to `shrubs`, as thicket() of mini-bush.js takes them. */
export function addCourtBeds(batch, beds, { unit, vertical, ground, compact }, shrubs) {
  const n = compact ? 10 : 20;
  for (const bed of beds) {
    const outer = outlineOf(bed, unit, n),
      inner = outlineOf(bed, unit, n, RIM),
      lawn = bed.level - 0.06 * vertical,
      tone = C.rim[bed.rim],
      own = (salt) => hash(bed.x, bed.z, salt),
      put = ([x, z], y, normal, color) => batch.push(x, y, z, ...normal, color, 0, 0, -1);
    outer.forEach((a, i) => {
      const b = outer[(i + 1) % n],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        normal = [(b[1] - a[1]) / l, 0, (a[0] - b[0]) / l],
        [low, high] = [a, b].map((q) => ground(...q) - 0.2 * vertical),
        first = put(a, low, normal, tone);
      put(a, bed.level, normal, tone);
      put(b, bed.level, normal, tone);
      put(b, high, normal, tone);
      batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
    const up = [0, 1, 0],
      top = [...outer, ...inner].map((q) => put(q, bed.level, up, tone))[0],
      green = inner.map((q) => put(q, lawn, up, C.turf))[0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      batch.index.push(top + i, top + n + i, top + j, top + j, top + n + i, top + n + j);
      if (i > 1) batch.index.push(green, green + i, green + i - 1);
    }
    // Low plants in an arc behind the tree, and flowers of one color before it.
    const [a, b] = bed.half,
      bloom = pick(C.bloom, own(7)),
      many = Math.round(a * (compact ? 1.6 : 3)),
      stand = (s, t, r, color, tall) => {
        const [x, z] = spot(bed, unit, s, t);
        shrubs.push([x, lawn - 0.04 * vertical, z, r / unit, color, own(s + 9) * 6.28, tall]);
      };
    for (let i = 0; i < many; i++) {
      const turn = Math.PI * (1.12 + (0.76 * i) / (many - 1)),
        r = 0.34 + 0.2 * own(i + 10);
      stand((a - 0.85) * Math.cos(turn), (b - 0.85) * Math.sin(turn), r, pick(C.leaf, 0.7 * own(8) + 0.3 * own(i + 30)), 0.95);
    }
    const flowers = compact ? 0 : Math.round(a * 1.5);
    for (let i = 0; i < flowers; i++)
      stand((a - 1.1) * (-0.7 + (1.4 * i) / (flowers - 1)), (b - 0.75) * (1 - 1.3 * bed.bend) - 0.25 * own(i + 50), 0.17 + 0.06 * own(i + 60), i % 3 ? bloom : C.leaf[1], 0.9);
    if (own(11) < 0.45 && a > 2.5) for (const k of [0, 1]) {
      const [x, z] = spot(bed, unit, (own(12) < 0.5 ? -1 : 1) * (a * 0.55 - 0.7 * k), 0.15 + 0.3 * k),
        r = 0.55 - 0.2 * k;
      addTurned(batch, x, z, [[-0.1, r], [0.5 * r, r * 0.95, C.rock[0]], [1.05 * r, r * 0.55, C.rock[1]], [1.2 * r, 0, C.rock[2]]].map(([y, wide, color]) => [lawn + y * vertical, wide / unit, color]), compact ? 5 : 7);
    }
  }
}
