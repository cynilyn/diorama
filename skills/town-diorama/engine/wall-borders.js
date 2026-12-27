import { Color } from "three";
import { wallPen } from "./wall-pen.js";

// Narrow beds at the foot of the walls of houses, with a rim of bricks, stones or tiles: low shrubs behind and flowers of one
// color before them, or the vegetables of whoever lives there. Lengths are in metres.

export const DEEP = 0.85, // from the wall
  LONG = [2.2, 5.5];
const EVERY = 7, // metres of wall for each
  CORNER = 0.8, // metres that stay clear at the ends of a wall, where pipes come down
  SHARE = 0.5, // of the places
  PASS = 1, // metres to whatever is opposite
  STEEP = 0.5, // metres of fall along one
  MOST = 45; // in a chunk
const list = (...hexes) => hexes.map((hex) => new Color(hex));
const C = {
  rim: list("#a8694e", "#c3bcae", "#aaa79f", "#8f5a45"), soil: new Color("#6d5640"), leaf: list("#4a7a3a", "#5f8a3e", "#3f6f3d", "#6f9444"),
  bloom: list("#d9798c", "#e6c04f", "#e9e4da", "#b684c2", "#dd8a5a", "#c9525a"),
};
const hash = (x, z, salt) => {
  const n = Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453;
  return n - Math.floor(n);
};
const pick = (tones, n) => tones[Math.floor(n * tones.length) % tones.length];
const countOf = ({ length }) => Math.max(0, Math.floor((length - 2 * CORNER) / EVERY + 0.65));
const placesOf = ({ a, length }, unit) => Array.from({ length: countOf({ length }) }, (_, i) => i)
  .filter((i) => hash(a[0] * unit, a[1] * unit, 70 + i) < SHARE);
/** Whether a wall gets one, if there is room. */
export const bordered = (wall, unit) => placesOf(wall, unit).length > 0;

/**
 * Pure. The beds at the `walls`, as { wall, s, half, n }, `s` metres along a wall to their middle. The walls are those of planBacks() in
 * shop-backs.js, and `free` and `built` as well.
 */
export function planBorders(walls, { unit, free, built = () => false }) {
  const beds = [];
  for (const wall of walls.filter(({ use }) => use === "house")) {
    const { a, ux, uz, nx, nz, length, clear } = wall,
      cell = (length - 2 * CORNER) / countOf(wall);
    for (const i of placesOf(wall, unit)) {
      const own = (salt) => hash(a[0] * unit, a[1] * unit, salt + i * 7),
        on = (s, out) => [a[0] + (s * ux + out * nx) / unit, a[1] + (s * uz + out * nz) / unit];
      // The longest that fits, in the middle of its place or at one of its ends.
      const bed = [1, 0.75, 0.5].flatMap((share) => [0.5, 0, 1].map((t) => {
        const half = Math.min(LONG[1], cell - 0.4) * share * 0.5;
        return { half, s: CORNER + i * cell + 0.2 + half + (cell - 0.4 - 2 * half) * t };
      })).find(({ s, half }) => half * 2 >= LONG[0] && clear(s, half + 0.15, DEEP + 0.1) &&
        [-1, -0.5, 0, 0.5, 1].every((k) => !built(...on(s + k * half, DEEP + PASS)) && free(...on(s + k * half, DEEP * 0.75), 0.25)));
      if (bed) beds.push({ wall, ...bed, n: own(80) });
    }
  }
  return beds.sort((a, b) => a.n - b.n).slice(0, MOST);
}

/** Draws them and adds their plants to `shrubs`, as thicket() of mini-bush.js takes them. Returns { x, z, radius } of what is in the way. */
export function addBorders(batch, beds, { unit, vertical, level }, shrubs) {
  const taken = [];
  for (const { wall, s, half, n } of beds) {
    const { a, ux, uz, nx, nz } = wall,
      on = (k, out) => [a[0] + (k * ux + out * nx) / unit, a[1] + (k * uz + out * nz) / unit],
      heights = [-1, 0, 1].flatMap((k) => [0.1, DEEP].map((out) => level(...on(s + k * half, out)))),
      [low, foot] = [Math.min(...heights), Math.max(...heights)];
    if (foot - low > STEEP * vertical) continue;
    const pen = wallPen(batch, { ...wall, foot }, { unit, vertical }),
      own = (salt) => (n * 997 + salt * 0.6180339887) % 1,
      down = -0.15 - (foot - low) / vertical,
      rim = pick(C.rim, own(1));
    pen.box(s - half, s + half, 0, DEEP, down, 0.24, rim);
    pen.quad([[s + half - 0.12, DEEP - 0.12, 0.25], [s - half + 0.12, DEEP - 0.12, 0.25], [s - half + 0.12, 0, 0.25], [s + half - 0.12, 0, 0.25]], [0, 1, 0], C.soil);
    const [kitchen, bloom, leaf] = [own(2) < 0.25, pick(C.bloom, own(3)), own(4)],
      plant = (k, out, r, color, tall) => {
        const [x, z] = on(s + k, out);
        shrubs.push([x, foot + 0.2 * vertical, z, r / unit, color, own(k + 5) * 6.28, tall]);
      };
    const rows = kitchen ? [[0.22, 0.19, 0.42, 0], [0.6, 0.17, 0.42, 0]] : [[0.27, 0.27, 0.5, 0], [0.64, 0.14, 0.36, 1]];
    for (const [out, r, every, flowers] of rows) {
      const count = Math.floor((2 * half - 0.5) / every);
      for (let i = 0; i <= count; i++) {
        const k = -half + 0.25 + ((2 * half - 0.5) * i) / count,
          big = 0.85 + 0.3 * own(i * 3 + out);
        plant(k, out, r * big, flowers && i % 4 ? bloom : pick(C.leaf, 0.6 * leaf + 0.4 * own(i + 11)), kitchen ? 1.15 : 1);
      }
    }
    for (let i = 0, count = Math.ceil(half / 0.6); i <= count; i++) {
      const [x, z] = on(s - half + (2 * half * i) / count, DEEP / 2);
      taken.push({ x, z, radius: DEEP / 2 + 0.1 });
    }
  }
  return taken;
}
