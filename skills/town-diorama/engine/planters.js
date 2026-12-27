// Raised planters on the paving before shops, apartment blocks and car parks, and what grows in the
// kitchen gardens of block-ground.js. All of it joins the mesh of a chunk; the shrubs are instances,
// see mini-bush.js. A planter stands whole or not at all. Lengths are in metres, points in map units.

import { Color } from "three";
import { gardenTones, rowsOf } from "./block-ground.js";

const SOLID = -1, // code of the `facade` attribute, see region.js
  HALF = 0.65, // of the width of a planter
  RIM = 0.16,
  HIGH = 0.5,
  TUB = 0.36, // half of the width of a tub
  SHORT = 2.4, // least length
  PIECE = 3.2; // longest piece, for slopes
/**
 * What grows in the rows, one kind for each of the tones of block-ground.js: metres from one to the next, the widths
 * of the foot, the belly and the crown, how high the belly and the crown are, their two colours, and whether it is tied to stakes.
 */
const KINDS = [
  { step: 0.62, wide: [0.2, 0.31, 0.13], high: [0.13, 0.33], tones: ["#4f7d33", "#b9cf7c"] }, // cabbage
  { step: 0.5, wide: [0.13, 0.23, 0.1], high: [0.1, 0.2], tones: ["#7fa03f", "#a9c25c"], other: ["#7a3d3f", "#a35a4c"] }, // lettuce, green and red
  { step: 0.8, wide: [0.12, 0.34, 0.14], high: [0.45, 0.85], tones: ["#3f6d2f", "#5c8c3c"], stakes: true }, // peppers
  { step: 0.42, wide: [0.05, 0.1, 0.16], high: [0.3, 0.62], tones: ["#cfd8a8", "#5c8f4d"] }, // spring onions
];
const RIDGE = 0.14; // metres that a row is raised
const paint = (list) => list.map((hex) => new Color(hex)),
  stones = paint(["#b9b3a6", "#a9a69c", "#c6beae"]),
  [soil, edging] = paint([gardenTones.soil, gardenTones.edging]),
  leaves = paint(["#47783a", "#5f8a3c", "#33663c", "#75913f"]),
  blooms = paint(["#ee9fb4", "#f2c04a", "#f7f1e2", "#d9705e"]),
  kinds = KINDS.map((o) => ({ ...o, tones: paint(o.tones), other: paint(o.other ?? o.tones) })),
  [film, stake] = paint(["#4a4a47", "#b8a27c"]);
const part = (n) => n - Math.floor(n),
  hash = (x, z, salt) => part(Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453);

/** Draws blocks along the line from a to b: `s` metres from a, `t` to its side. */
function pen(batch, a, b, { ground, unit, vertical }) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    at = (s, t) => [a[0] + (ux * s - uz * t) / unit, a[1] + (uz * s + ux * t) / unit];
  /** With its foot in the ground, or all at one level above `base`. The top is `lean` metres smaller on all sides. */
  function block(s0, s1, t0, t1, y0, y1, color, { top = color, base = null, lean = 0 } = {}) {
    const corner = ([s, t], up) => {
      const [x, z] = at(up ? (s === s0 ? s0 + lean : s1 - lean) : s, up ? (t === t0 ? t0 + lean : t1 - lean) : t);
      return [x, (base ?? ground(x, z)) + (up ? y1 : y0) * vertical, z];
    };
    const foot = [[s0, t0], [s0, t1], [s1, t1], [s1, t0]],
      lid = foot.map((q) => corner(q, true));
    foot.forEach((q, i) => {
      const r = foot[(i + 1) % 4],
        [n, m] = [[-1, 0], [0, 1], [1, 0], [0, -1]][i],
        k = [corner(q), corner(r), lid[(i + 1) % 4], lid[i]].map((p) => batch.push(...p, ux * n - uz * m, 0, uz * n + ux * m, color, 0, 0, SOLID))[0];
      batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    const k = lid.map((p) => batch.push(...p, 0, 1, 0, top, 0, 0, SOLID))[0];
    batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  return { at, block, long: l * unit };
}

/**
 * Planters along `lines` of [from, to] whose middle `here(x, z)` accepts. `free(x, z, metres)` tells where nothing else
 * stands. Returns the `shrubs` in them and `covers(x, z, metres)`, for all that comes later.
 */
export function addPlanters(batch, lines, { ground, unit, vertical, compact, here, free }) {
  const shrubs = [],
    stood = [];
  for (const [a, b] of lines) {
    if (!here((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
    const { at, block, long } = pen(batch, a, b, { ground, unit, vertical });
    if (long < SHORT) continue;
    // Long ones leave a way through.
    const count = Math.ceil(long / 9),
      each = (long - (count - 1) * 1.6) / count,
      look = Math.floor(hash(...a, 1) * stones.length);
    for (let i = 0; i < count; i++) {
      const s0 = i * (each + 1.6),
        s1 = s0 + each,
        steps = Math.ceil(each / 1.2);
      if (!Array.from({ length: steps + 1 }, (_, k) => at(s0 + (each * k) / steps, 0)).every(([x, z]) => free(x, z, HALF + 0.5))) continue;
      const levels = [s0, (s0 + s1) / 2, s1].flatMap((s) => [-HALF, HALF].map((t) => ground(...at(s, t)))),
        base = Math.max(...levels);
      if (base - Math.min(...levels) > 0.6 * vertical) continue; // too steep for a level one
      block(s0, s1, -HALF, HALF, -0.8, HIGH, stones[look], { base });
      block(s0 + RIM, s1 - RIM, RIM - HALF, HALF - RIM, HIGH, HIGH + 0.02, soil, { base });
      const step = compact ? 1.5 : 0.85,
        n = Math.max(2, Math.round((each - 0.7) / step)),
        kind = Math.floor(hash(...a, 2) * leaves.length);
      for (let k = 0; k < n; k++) {
        const own = hash(a[0] + k, a[1] + i, 3),
          [x, z] = at(s0 + 0.55 + ((each - 1.1) * k) / (n - 1), (own - 0.5) * 0.2),
          flower = !compact && k % 3 === 1 && own > 0.35;
        shrubs.push([x, base + (HIGH - 0.05) * vertical, z, (flower ? 0.3 : 0.44 + 0.12 * own) / unit, flower ? blooms[look] : leaves[kind], own * 6.28, 0.95 + 0.3 * own]);
      }
      stood.push({ a: at(s0, 0), b: at(s1, 0) });
    }
  }
  const covers = (x, z, metres = 0) => stood.some(({ a, b }) => {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) * unit < HALF + metres;
  });
  return { shrubs, covers, count: stood.length };
}

/** Low tubs of stone on `tubs` of [from, to], see street-trees.js, that taper to their foot. Returns the shrubs in them. */
export function addTubs(batch, tubs, { level, unit, vertical }) {
  const shrubs = [];
  for (const [a, b] of tubs) {
    const { at, block, long } = pen(batch, a, b, { ground: level, unit, vertical }),
      base = Math.max(...[0, long].flatMap((s) => [-TUB, TUB].map((t) => level(...at(s, t))))),
      stone = stones[Math.floor(hash(...a, 1) * stones.length)],
      n = Math.max(1, Math.round(long / 0.55));
    block(0.05, long - 0.05, 0.05 - TUB, TUB - 0.05, -0.3, 0.34, stone, { base });
    block(0, long, -TUB, TUB, 0.3, 0.44, stone, { base });
    block(0.09, long - 0.09, 0.09 - TUB, TUB - 0.09, 0.44, 0.455, soil, { base });
    for (let k = 0; k < n; k++) {
      const own = hash(a[0] + k, a[1], 3),
        [x, z] = at((long * (k + 0.5)) / n, (own - 0.5) * 0.12);
      // A green one in the middle of flowers, or a green one alone.
      const green = n === 1 ? own < 0.5 : k === (n >> 1);
      shrubs.push([x, base + 0.38 * vertical, z, (green ? 0.36 : 0.27) / unit, green ? leaves[Math.floor(own * 97) % leaves.length] : blooms[Math.floor(own * 89) % blooms.length], own * 6.28, green ? 1.25 : 0.95]);
    }
  }
  return shrubs;
}

/** One plant at [x, z] with its foot at `y`: a belly that opens from the foot and a crown over it, all in map units. */
function plant(batch, [x, z], y, { wide, high }, [leaf, heart], size, turn, { unit, vertical, sides }) {
  const rings = [[wide[0], -0.03, leaf], [wide[1], high[0], leaf], [wide[2], high[1], heart]].map(([r, up, tone], k) =>
    Array.from({ length: sides }, (_, i) => {
      const a = turn + ((i + k * 0.5) / sides) * Math.PI * 2,
        [cx, cz] = [Math.cos(a), Math.sin(a)];
      return batch.push(x + (cx * r * size) / unit, y + up * size * vertical, z + (cz * r * size) / unit, cx * 0.75, k * 0.45 + 0.1, cz * 0.75, tone, 0, 0, SOLID);
    }));
  const top = batch.push(x, y + (high[1] + 0.03) * size * vertical, z, 0, 1, 0, heart, 0, 0, SOLID);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (const [low, up] of [[rings[0], rings[1]], [rings[1], rings[2]]]) batch.index.push(low[i], up[i], low[j], low[j], up[i], up[j]);
    batch.index.push(rings[2][i], top, rings[2][j]);
  }
}

/** The edging and the rows of the kitchen gardens whose middle `here(x, z)` accepts. */
export function addCrops(batch, gardens, { ground, unit, vertical, compact, here }) {
  for (const garden of gardens) {
    const { p, kind, box, seed } = garden;
    if (kind !== "crops" || !here((box[0] + box[1]) / 2, (box[2] + box[3]) / 2)) continue;
    p.forEach((a, i) => {
      const { block, long } = pen(batch, a, p[(i + 1) % 4], { ground, unit, vertical }),
        n = Math.ceil(long / PIECE);
      for (let k = 0; k < n; k++) block((long * k) / n, (long * (k + 1)) / n, -0.12, 0.12, -0.3, 0.22, edging);
    });
    for (const [i, { a, b, tone, length }] of rowsOf(garden, unit).entries()) {
      const { at, block } = pen(batch, a, b, { ground, unit, vertical }),
        kind = kinds[tone],
        n = Math.floor(length / (kind.step * (compact ? 3 : 1))),
        parts = Math.ceil(length / PIECE),
        size = compact ? 1.35 : 1;
      // The raised bed, under black film against weeds in every other group of rows.
      for (let k = 0; k < parts; k++)
        block((length * k) / parts, (length * (k + 1)) / parts, -0.42, 0.42, -0.2, RIDGE, (seed + tone) % 2 ? film : soil, { lean: parts > 1 ? 0 : 0.1 });
      for (let k = 0; k < n; k++) {
        const own = hash(a[0] + k, a[1] + i, 5),
          s = (length * (k + 0.5)) / n;
        if (own < 0.06) continue; // already eaten
        const spot = at(s, (own - 0.5) * 0.12);
        plant(batch, spot, ground(...spot) + RIDGE * vertical, kind, i % 2 ? kind.other : kind.tones, size * (0.85 + 0.3 * own), own * 6, { unit, vertical, sides: compact ? 4 : 5 });
        if (kind.stakes && !compact && k % 3 === 1) block(s + 0.34, s + 0.38, -0.02, 0.02, 0, 1.25, stake);
      }
    }
  }
}
