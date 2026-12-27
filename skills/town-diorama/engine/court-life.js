import { Color } from "three";
import { addBar, addTurned } from "./bars.js";
import { inside } from "./block-paving.js";
import { european } from "./theme.js";
import { wallPen } from "./wall-pen.js";

// What neighbours leave on the open ground between their houses, near a wall: a low platform of boards to sit on, jars
// of sauce on a base of stone, tubs with vegetables, a rack with the washing, bicycles at a rail and a bench.
// Lengths are in metres, points in map units.

/** Half the length and the width that each takes, and its weights at a house and at a shop. Platforms and jars are Korean. */
export const COURT = {
  ...(european ? {} : { platform: [1.5, 1.05, { house: 26, shop: 8 }], jars: [1.3, 0.8, { house: 20 }] }), tubs: [1.7, 0.7, { house: 22, shop: 18 }],
  washing: [1.3, 0.6, { house: 18 }], bicycles: [1.5, 0.95, { house: 14, shop: 40 }], bench: [1.6, 0.5, { house: 10, shop: 34 }],
};
const OUT = 2.3, // metres of the way left free along a wall
  SHARE = { house: 0.85, shop: 0.5 }, // of the walls
  LONG = 5, // metres of the shortest wall
  APART = 7, // metres between two of them
  STEEP = 0.3; // metres of fall below one
const paint = (...list) => list.map((hex) => new Color(hex));
const C = {
  board: paint("#a98255", "#b48d5f", "#9b754b"), leg: new Color("#6f5236"), mat: paint("#c4574a", "#4f7f9b", "#d8b25a", "#6b9160"), table: new Color("#7d4f33"),
  glaze: paint("#5b3a2a", "#6a4532", "#4a3026"), lid: new Color("#7b543d"), stone: new Color("#b9b4a8"),
  tub: paint("#a4553d", "#dfe4e2", "#6f4a38", "#4f6f86"), soil: new Color("#5f4a36"), leaf: paint("#5f8a3e", "#76a04a", "#4f7a3a"),
  steel: new Color("#aab1b3"), cloth: paint("#f0eee6", "#7fa3bf", "#d98f86", "#e6cf86", "#9bb58c"),
  frame: paint("#b8473b", "#3f6f95", "#e4e4de", "#3c4245", "#5a8a6a"), tyre: new Color("#2b2e30"),
  parasol: paint("#c4574a", "#3f7f78", "#d8a441"),
};
const hash = (x, z, salt) => {
  const n = Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453;
  return n - Math.floor(n);
};
const pick = (tones, n) => tones[Math.floor(n * tones.length) % tones.length];

/**
 * Pure. Where they stand, as { kind, x, z, u, v, half, seed, wall } like the stock of yard-stock.js, with `u`, `v` along the wall.
 * `houses` are { p, shop, sides } with the sides that sidesOf() of region-facades.js tells. `free(x, z, metres)` tells where nobody
 * walks or drives and nothing stands.
 */
export function planCourts(houses, { unit, vertical, ground, free }) {
  const list = [],
    cells = new Map(),
    cell = (x, z, i = 0, j = 0) => `${Math.floor((x * unit) / APART) + i},${Math.floor((z * unit) / APART) + j}`,
    alone = (x, z) => [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => (cells.get(cell(x, z, i, j)) ?? []).every((o) => Math.hypot(o.x - x, o.z - z) * unit > APART)));
  for (const { p, shop, sides } of houses) {
    const use = shop ? "shop" : "house";
    for (const { a, l, ux, uz, nx, nz } of sides) {
      const own = (salt) => hash(a.x * unit, a.y * unit, salt),
        length = l * unit;
      if (length < LONG || own(1) > SHARE[use]) continue;
      let roll = own(2) * Object.values(COURT).reduce((sum, [, , weight]) => sum + (weight[use] ?? 0), 0);
      const kind = Object.keys(COURT).find((k) => (roll -= COURT[k][2][use] ?? 0) < 0),
        [along, across] = COURT[kind];
      for (const t of [0.5, 0.2, 0.8]) {
        const s = Math.max(along, Math.min(length - along, length * t)),
          out = OUT + across + 1.2 * own(3),
          at = (m, o) => [a.x + ((s + m) * ux + (out + o) * nx) / unit, a.y + ((s + m) * uz + (out + o) * nz) / unit],
          [x, z] = at(0, 0),
          spots = [-1, 0, 1].flatMap((i) => [-1, 1].map((j) => at(i * along, j * across)));
        if (inside([p], [x, z]) || !alone(x, z) || !free(x, z, across) || !spots.every((q) => free(...q, 0.5))) continue;
        const levels = spots.map((q) => ground(...q));
        if (Math.max(...levels) - Math.min(...levels) > STEEP * vertical) continue;
        const item = { kind, x, z, u: ux, v: uz, half: [along, across], seed: own(4), wall: { nx, nz } };
        list.push(item);
        cells.set(cell(x, z), [...(cells.get(cell(x, z)) ?? []), item]);
        break;
      }
    }
  }
  return list;
}

const draw = {
  platform({ box, turned, bar }, own, simple) {
    for (const s of [-1.15, 1.15]) for (const t of [-0.75, 0.75]) box(s - 0.08, s + 0.08, t - 0.08, t + 0.08, 0, 0.36, C.leg);
    const boards = simple ? 1 : 5;
    for (let i = 0; i < boards; i++) {
      const [from, to] = [i, i + 1].map((k) => -1.35 + (2.7 * k) / boards);
      box(from + 0.02, to - 0.02, -0.95, 0.95, 0.36, 0.46, C.board[i % 3]);
    }
    if (simple) return;
    box(-0.35, 0.35, -0.3, 0.3, 0.6, 0.66, C.table);
    for (const s of [-0.28, 0.28]) box(s - 0.04, s + 0.04, -0.22, 0.22, 0.46, 0.6, C.table);
    for (const s of [-0.85, 0.85]) box(s - 0.24, s + 0.24, -0.26, 0.26, 0.46, 0.53, pick(C.mat, own(5 + s)));
    if (own(1) > 0.45) return;
    bar([0, 0, 0.66], [0, 0, 2.5], 0.06, C.steel);
    const tone = pick(C.parasol, own(2));
    turned(0, 0, [[2.12, 1.3], [2.62, 0, tone]], 8);
    turned(0, 0, [[2.6, 0], [2.11, 1.29, tone]], 8); // from below
  },
  jars({ box, turned }, own, simple) {
    box(-1.25, 1.25, -0.75, 0.75, -0.2, 0.18, C.stone);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      if (own(i * 2 + j) < 0.12) continue;
      const r = (j ? 0.29 : 0.22) * (0.8 + 0.35 * own(i + j * 5 + 10)),
        [s, t, tall] = [(i - 1.5) * 0.6, j ? -0.34 : 0.3, r * 2.7],
        tone = pick(C.glaze, own(i + j * 4 + 20));
      turned(s, t, [[0.18, r * 0.62], [0.18 + tall * 0.55, r, tone], [0.18 + tall * 0.92, r * 0.68, tone], [0.18 + tall * 0.95, r * 0.8, C.lid], [0.18 + tall * 1.08, 0, C.lid]], simple ? 4 : 8);
    }
  },
  tubs({ box, bush }, own) {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
      if (own(i * 2 + j) < 0.18) continue;
      const [s, t] = [(i - 2) * 0.66, (j - 0.5) * 0.7],
        tone = pick(C.tub, own(i + j * 7 + 20));
      box(s - 0.27, s + 0.27, t - 0.2, t + 0.2, 0, 0.3, tone, C.soil);
      bush(s, t, 0.27, 0.2 + 0.07 * own(i + j * 5 + 40), pick(C.leaf, own(i + 50)));
    }
  },
  washing({ box, bar }, own) {
    for (const s of [-1.15, 1.15]) {
      bar([s, -0.45, 0], [s, 0, 1.35], 0.05, C.steel);
      bar([s, 0.45, 0], [s, 0, 1.35], 0.05, C.steel);
    }
    for (const t of [-0.2, 0.2]) {
      box(-1.2, 1.2, t - 0.02, t + 0.02, 1.33, 1.37, C.steel);
      for (let i = 0; i < 4; i++) {
        const k = i + (t > 0 ? 4 : 0);
        if (own(k) < 0.2) continue;
        const s = (i - 1.5) * 0.56,
          half = 0.17 + 0.08 * own(k + 10);
        box(s - half, s + half, t - 0.035, t + 0.035, 0.6 + 0.3 * own(k + 20), 1.39, pick(C.cloth, own(k + 30)));
      }
    }
  },
  bicycles({ box, bar, wheel }, own, simple) {
    box(-1.45, 1.45, -0.62, -0.56, 0.3, 0.36, C.steel);
    for (const s of [-1.4, 1.4]) box(s - 0.03, s + 0.03, -0.62, -0.56, 0, 0.3, C.steel);
    for (let i = 0; i < 4; i++) {
      if (own(i) < 0.2 || (simple && i % 2)) continue;
      const s = (i - 1.5) * 0.68,
        tone = pick(C.frame, own(i + 10));
      for (const t of [-0.5, 0.5]) wheel(s, t, 0.31);
      bar([s, -0.42, 0.66], [s, 0.12, 0.62], 0.05, tone);
      if (simple) continue;
      bar([s, 0.5, 0.33], [s, 0.12, 0.66], 0.04, tone);
      bar([s, -0.42, 0.7], [s, 0.05, 0.3], 0.05, tone);
      bar([s, -0.5, 0.33], [s, -0.4, 0.92], 0.045, tone);
      box(s - 0.24, s + 0.24, -0.42, -0.37, 0.92, 0.96, C.tyre);
      box(s - 0.07, s + 0.07, 0.02, 0.28, 0.72, 0.79, C.tyre);
      if (own(i + 20) < 0.5) box(s - 0.16, s + 0.16, -0.78, -0.52, 0.66, 0.9, C.steel, C.tyre);
    }
  },
  bench({ box, bush }, own) {
    for (const s of [-0.7, 0.7]) box(s - 0.06, s + 0.06, -0.2, 0.22, 0, 0.42, C.stone);
    for (const t of [-0.14, 0.02, 0.18]) box(-0.95, 0.95, t - 0.065, t + 0.065, 0.42, 0.48, C.board[0]);
    for (const s of [-1.35, 1.35]) {
      box(s - 0.24, s + 0.24, -0.24, 0.24, 0, 0.46, C.stone, C.soil);
      bush(s, 0, 0.42, 0.3 + 0.05 * own(s), pick(C.leaf, own(3)));
    }
  },
};

/**
 * Draws those of `courts` whose middle `here(x, z)` accepts into a `batch` of region.js, and adds their low plants to `shrubs`,
 * as thicket() of mini-bush.js takes them.
 */
export function addCourts(batch, courts, { unit, vertical, ground, compact, here }, shrubs) {
  for (const { kind, x, z, u, v, half, seed, wall: { nx, nz } } of courts) {
    if (!here(x, z)) continue;
    const at = (s, t) => [x + (u * s + nx * t) / unit, z + (v * s + nz * t) / unit],
      foot = Math.max(...[-1, 1].flatMap((i) => [-1, 1].map((j) => ground(...at(i * half[0], j * half[1]))))),
      up = (y) => foot + y * vertical,
      own = (n) => hash(x * unit, z * unit, n + seed),
      pen = wallPen(batch, { a: [x, z], ux: u, uz: v, nx, nz, foot }, { unit, vertical }),
      place = ([s, t, y]) => {
        const [a, b] = at(s, t);
        return [a, up(y), b];
      };
    draw[kind]({
      box: (s0, s1, t0, t1, y0, y1, tone, lid = tone) => pen.box(s0, s1, t0, t1, y0, y1, tone, lid, { back: true }),
      turned: (s, t, rings, sides) => addTurned(batch, ...at(s, t), rings.map(([y, r, tone]) => [up(y), r / unit, tone]), sides),
      bar: (a, b, wide, tone) => addBar(batch, place(a), place(b), wide / unit, tone, { sides: 4 }),
      wheel: (s, t, r) => addBar(batch, place([s - 0.03, t, r / (vertical * unit)]), place([s + 0.03, t, r / (vertical * unit)]), (2 * r) / unit, C.tyre, { sides: compact ? 6 : 8, caps: true }),
      bush: (s, t, y, r, tone) => shrubs.push([...place([s, t, y]), r / unit, tone, own(s) * 6.28, 0.95]),
    }, own, compact);
  }
}
