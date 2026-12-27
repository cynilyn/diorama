// Burial grounds as they lie on Korean hillsides: rows of round mounds under grass that look down the
// slope, each with a table of stone before it and often an upright stone beside that. Nothing is
// written on them.
import { Color } from "three";
import { inside } from "./block-paving.js";

const ROW = 7.2, // metres from row to row, down the slope
  SPOT = 5.6, // and from mound to mound
  PATH = 2.6, // of a way up between two parts, after every so many mounds
  PART = 5,
  RIM = 3.4, // metres that stay free inside the border
  EMPTY = 0.1, // share of the places that nobody has taken
  LEVEL = 0.02; // slope from which it decides which way they look
/** Most mounds of a town, which shares them out over its grounds. */
export const GRAVES = 900;
const tones = {
  lawn: "#86a457", mown: "#9ab565", bare: "#b3a67d",
  grass: ["#7d9f4d", "#88a856", "#749748"].map((c) => new Color(c)),
  stone: ["#b9b7ae", "#a9a89f", "#c6c3b8"].map((c) => new Color(c)),
  dark: new Color("#4b4e4f"),
};
const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/**
 * The mounds on the `areas` of the kind "cemetery" as { a, list: [{ x, z, r, tall, stele }], fx, fz },
 * where fx, fz is the way they look. `free(x, z)` tells whether a place is open ground.
 */
export function planGraves(areas, { unit, ground, vertical, free }) {
  const grounds = areas.filter(({ kind }) => kind === "cemetery").map((a) => {
    const [p] = a.rings,
      [cx, cz] = [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length),
      far = 12 / unit,
      slope = [ground(cx - far, cz) - ground(cx + far, cz), ground(cx, cz - far) - ground(cx, cz + far)].map((d) => d / vertical / 24),
      steep = Math.hypot(...slope),
      [fx, fz] = steep > LEVEL ? slope.map((d) => d / steep) : [0, 1],
      reach = Math.max(...p.map(([x, z]) => Math.hypot(x - cx, z - cz))) * unit,
      list = [];
    const at = (s, t) => [cx + (s * -fz + t * fx) / unit, cz + (s * fx + t * fz) / unit];
    const open = (s, t) => [[0, 0], [RIM, 0], [-RIM, 0], [0, RIM], [0, -RIM]].every(([e, f]) => {
      const q = at(s + e, t + f);
      return inside(a.rings, q) && free(...q);
    });
    const wide = PART * SPOT + PATH;
    for (let t = -Math.ceil(reach / ROW) * ROW; t <= reach; t += ROW)
      for (let n = -Math.ceil(reach / wide) * PART; ; n++) {
        const s = Math.floor(n / PART) * wide + (((n % PART) + PART) % PART) * SPOT + SPOT / 2 + PATH / 2;
        if (s > reach) break;
        const [x, z] = at(s, t);
        if (!open(s, t) || pick(x, z, 1) < EMPTY) continue;
        const size = pick(x, z, 2);
        list.push({ x, z, r: 1.55 + 0.45 * size, tall: 0.95 + 0.35 * size, stele: pick(x, z, 3) < 0.62 });
      }
    return { a, list, fx, fz };
  });
  // Too many would only cost time. Then some go everywhere, not all in one corner.
  const all = grounds.reduce((sum, { list }) => sum + list.length, 0);
  if (all > GRAVES) for (const g of grounds) g.list = g.list.filter(({ x, z }) => pick(x, z, 4) < GRAVES / all);
  return grounds;
}

/** Paints the lawn below them, over whatever the ground was before. */
export function paintGraves(ctx, graves, [x, z, w, d], { unit, detailed }) {
  for (const { a, list, fx, fz } of graves) {
    const [x0, x1, z0, z1] = a.box;
    if (x0 > x + w || x1 < x || z0 > z + d || z1 < z || !list.length) continue;
    ctx.save();
    ctx.beginPath();
    for (const p of a.rings) p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.closePath();
    ctx.fillStyle = tones.lawn;
    ctx.fill("evenodd");
    ctx.clip("evenodd");
    if (detailed) {
      // The level bed of a mound, and the earth in front of the stones where people bow.
      for (const { x: u, z: v, r } of list) {
        for (const [off, size, tone] of [[0.3, r + 0.95, tones.mown], [r + 1.9, 0.75, tones.bare]]) {
          ctx.beginPath();
          ctx.ellipse(u + (fx * off) / unit, v + (fz * off) / unit, size / unit, (size * 0.92) / unit, 0, 0, 2 * Math.PI);
          ctx.fillStyle = tone;
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

/** The mounds and their stones in a rectangle. */
export function addGraves(batch, graves, [x, z, w, d], { ground, unit, vertical, compact = false }) {
  const sides = compact ? 6 : 9,
    domes = compact ? [[1, 0], [0.62, 0.8]] : [[1, 0], [0.86, 0.55], [0.5, 0.9]];
  for (const { list, fx, fz } of graves)
    for (const { x: a, z: c, r, tall, stele } of list) {
      if (a < x || a >= x + w || c < z || c >= z + d) continue;
      const foot = ground(a, c),
        grass = tones.grass[Math.floor(pick(a, c, 5) * 3)],
        stone = tones.stone[Math.floor(pick(a, c, 6) * 3)];
      const rows = domes.map(([share, up]) => Array.from({ length: sides }, (_, i) => {
        const turn = (i / sides) * 2 * Math.PI,
          [u, v] = [Math.cos(turn), Math.sin(turn)],
          lift = 0.3 + 0.7 * up,
          l = Math.hypot(1, lift),
          [px, pz] = [a + (u * share * r) / unit, c + (v * share * r) / unit];
        return batch.push(px, (up ? foot : Math.min(foot, ground(px, pz)) - 0.2 * vertical) + up * tall * vertical, pz, u / l, lift / l, v / l, grass, 0, 0, -1);
      }));
      const top = batch.push(a, foot + tall * vertical, c, 0, 1, 0, grass, 0, 0, -1);
      for (let i = 0; i < sides; i++) {
        const k = (i + 1) % sides;
        for (let n = 1; n < rows.length; n++) batch.index.push(rows[n - 1][i], rows[n][i], rows[n][k], rows[n - 1][i], rows[n][k], rows[n - 1][k]);
        batch.index.push(rows.at(-1)[i], top, rows.at(-1)[k]);
      }
      /** A block from s0 to s1 across, t0 to t1 before the middle of the mound, and up to y. */
      const block = (s0, s1, t0, t1, y, tone) => {
        const p = [[s0, t0], [s1, t0], [s1, t1], [s0, t1]].map(([s, t]) => [a + (t * fx - s * fz) / unit, c + (t * fz + s * fx) / unit]),
          low = Math.min(...p.map((q) => ground(...q)));
        batch.add(p, low - 0.1 * vertical, foot + y * vertical, y, tone, tone, -1);
      };
      block(-0.75, 0.75, r + 0.25, r + 1.05, 0.42, stone);
      if (stele && !compact) {
        const side = pick(a, c, 7) < 0.5 ? -1 : 1;
        block(side * 1.25 - 0.32, side * 1.25 + 0.32, r + 0.1, r + 0.34, 1.35, pick(a, c, 8) < 0.4 ? tones.dark : stone);
      }
    }
}
