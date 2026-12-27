import { Color } from "three";
import { addTurned } from "./bars.js";
import { drawScooter } from "./shop-goods.js";
import { european } from "./theme.js";
import { wallPen } from "./wall-pen.js";

// What stands at the walls that no customer sees, behind shops and in the gaps between houses: gas cylinders on a
// chain, crates of empty bottles, kegs, boxes of foam from the fish market, bins for what is sorted, a barrow with
// folded boxes and the scooter for the deliveries. Nothing on them can be read. Lengths are in metres.

/** Most vertices of a chunk. Phones go without. */
export const BACKS_CAP = 9000;
const COST = { gas: 290, bottles: 160, kegs: 320, foam: 192, bins: 144, barrow: 180, scooter: 160 }; // vertices of each, about
/**
 * Metres along the wall and out of it that each kind takes, and its weights: at a blind wall of a shop, below the
 * windows of a shop that look into a yard, and at a house. A European town is too old for gas, foam and plastic.
 */
export const BACKS = european ? {
  bottles: [1.7, 0.6, { shop: 30 }], kegs: [1.4, 0.7, { shop: 30 }], barrow: [1.9, 0.9, { shop: 14, window: 1, house: 1 }],
} : {
  gas: [1.7, 0.5, { shop: 24, house: 8 }], bottles: [1.7, 0.6, { shop: 22 }], kegs: [1.4, 0.7, { shop: 10 }], foam: [1.5, 0.7, { shop: 14 }],
  bins: [2.7, 0.75, { shop: 14, house: 58 }], barrow: [1.9, 0.9, { shop: 8, window: 1, house: 12 }], scooter: [2, 1.4, { shop: 8, window: 3, house: 22 }],
};
const EVERY = 7, // metres of wall for each
  USED = european ? { shop: 0.7, window: 0.15, house: 0.1 } : { shop: 0.85, window: 0.3, house: 0.4 }, // share of the places
  PASS = 0.9, // metres to the next house, for whoever goes by
  CORNER = 0.9; // metres that a corner stays clear, where pipes come down
const list = (...hexes) => hexes.map((hex) => new Color(hex));
const C = {
  gas: list("#b3b7b4", "#a6abaa", "#c2c4bf"), cap: new Color("#6f7674"), steel: new Color("#a9b0b1"), rim: new Color("#7d8587"), dark: new Color("#2f3437"),
  crate: list("#3f7a4c", "#b07f34", "#3d638a", "#a8483a"), bottle: list("#2f5a3a", "#6b4422", "#31533c"), foam: list("#eef0ed", "#e4e8e6"), tape: new Color("#9fb4bf"),
  bin: list("#3f6fa0", "#4c8a56", "#d0a53c", "#8b9293", "#b5533f"), card: list("#b98f5e", "#a67d4e", "#c6a071"), wood: new Color("#9a7650"),
};
const hash = (x, z, salt) => {
  const n = Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453;
  return n - Math.floor(n);
};
/** The places along a wall that may be used: [index, count]. Told by the wall alone, as all else takes time to ask. */
function* placesOf({ a, length, use }, unit) {
  const count = Math.floor((length - 2 * CORNER) / EVERY + 0.6);
  for (let i = 0; i < count; i++) if (hash(a[0] * unit, a[1] * unit, i) <= USED[use]) yield [i, count];
}
/** Whether anything might stand at a wall. */
export const wanted = (wall, unit) => !placesOf(wall, unit).next().done;
const pick = (tones, n) => tones[Math.floor(n * tones.length) % tones.length];

/**
 * Pure. What stands at the `walls`, as { kind, s, wall, n } with `s` metres along it. A wall has its start `a` in map units, ux, uz,
 * nx, nz, `length`, `use` (shop, window or house) and `clear(s, half, out)`, which tells of doors and of what belongs to the house, and
 * `free(x, z, metres)` tells whether nobody walks and nothing stands around a point of the map, `built(x, z)` whether it is in a house.
 */
export function planBacks(walls, { unit, free, built = () => false }) {
  const placed = [];
  for (const wall of walls) {
    const { a, ux, uz, nx, nz, length, use, clear } = wall,
      own = (salt) => hash(a[0] * unit, a[1] * unit, salt),
      room = length - 2 * CORNER,
      total = Object.values(BACKS).reduce((sum, o) => sum + (o[2][use] ?? 0), 0);
    let last = null;
    for (const [i, count] of placesOf(wall, unit)) {
      let roll = own(20 + i) * total;
      const kind = Object.keys(BACKS).find((k) => (roll -= BACKS[k][2][use] ?? 0) < 0);
      if (kind === last) continue; // no two alike beside each other
      const [long, deep] = BACKS[kind],
        cell = room / count,
        slack = Math.max(0, cell - long - 0.3);
      if (cell < long) continue;
      const s = [own(40 + i), 0.5, 0, 1].map((t) => CORNER + i * cell + long / 2 + 0.15 + slack * t)
        .find((at) => {
          const spot = (k, out) => [a[0] + ((at + k * long) * ux + out * nx) / unit, a[1] + ((at + k * long) * uz + out * nz) / unit];
          return clear(at, long / 2 + 0.1, deep + 0.1) && [-0.5, 0, 0.5].every((k) => !built(...spot(k, deep + PASS)) && [0.3, deep].every((out) => free(...spot(k, out), 0.2)));
        });
      if (s === undefined) continue;
      placed.push({ kind, s, wall, n: own(60 + i) });
      last = kind;
    }
  }
  return placed;
}

const draw = {
  gas({ box }, s, n, turned) {
    const count = 2 + Math.floor(n * 2.99);
    for (let i = 0; i < count; i++) {
      const tone = pick(C.gas, hash(n, i, 1));
      turned(s + (i - (count - 1) / 2) * 0.42, 0.25, [[0, 0.17], [0.95, 0.18, tone], [1.1, 0.09, tone], [1.12, 0.1, C.cap], [1.28, 0.1, C.cap], [1.281, 0, C.cap]], 8);
    }
    box(s - count * 0.21, s + count * 0.21, 0.42, 0.45, 0.66, 0.7, C.dark);
  },
  bottles({ box }, s, n) {
    for (let i = 0; i < 3; i++) {
      const crate = pick(C.crate, hash(n, i, 2)),
        tall = 2 + Math.floor(hash(n, i, 3) * 3.4),
        m = s + (i - 1) * 0.52;
      for (let y = 0; y < tall; y++) box(m - 0.23, m + 0.23, 0.08, 0.46, y * 0.31, y * 0.31 + 0.27, crate, y === tall - 1 ? pick(C.bottle, hash(n, i, 4)) : crate);
    }
  },
  kegs(_, s, n, turned) {
    const count = 3 + (n > 0.5 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const [m, out, low] = i < 3 ? [s + (i - 1) * 0.44, 0.28, 0] : [s - 0.22, 0.28, 0.6];
      turned(m, out, [[low, 0.17], [low + 0.05, 0.2, C.rim], [low + 0.52, 0.2, C.steel], [low + 0.58, 0.17, C.rim], [low + 0.57, 0.08, C.steel], [low + 0.571, 0, C.dark]], 8);
    }
  },
  foam({ box }, s, n) {
    for (let i = 0; i < 2; i++) {
      const tall = 2 + Math.floor(hash(n, i, 5) * 3),
        m = s + (i - 0.5) * 0.66;
      for (let y = 0; y < tall; y++) {
        const by = 0.05 * (hash(n + y, i, 6) - 0.5);
        box(m - 0.29 + by, m + 0.29 + by, 0.1, 0.52, y * 0.27, y * 0.27 + 0.21, pick(C.foam, hash(n, y, 7)));
        box(m - 0.31 + by, m + 0.31 + by, 0.08, 0.54, y * 0.27 + 0.21, y * 0.27 + 0.26, C.foam[0]);
      }
      box(m - 0.04, m + 0.04, 0.075, 0.545, 0, tall * 0.27, C.tape);
    }
  },
  bins({ box }, s, n) {
    const first = Math.floor(n * 5),
      count = n > 0.35 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const tone = C.bin[(first + i) % C.bin.length],
        m = s - 0.98 + i * 0.58;
      box(m - 0.24, m + 0.24, 0.12, 0.58, 0.06, 0.88, tone);
      box(m - 0.27, m + 0.27, 0.09, 0.63, 0.88, 0.97, tone.clone().multiplyScalar(0.72));
    }
    // Folded boxes that lean against the wall, tied in a bundle.
    if (count === 3) for (let i = 0; i < 3; i++) box(s + 0.78 + i * 0.03, s + 1.3 - i * 0.05, 0.05 + i * 0.09, 0.12 + i * 0.09, 0, 0.8 - i * 0.12, pick(C.card, hash(n, i, 8)), undefined, { lean: -0.04 });
  },
  barrow({ box }, s, n) {
    for (const m of [-0.35, 0.35]) box(s + m - 0.2, s + m + 0.2, 0.68, 0.76, 0, 0.4, C.dark, C.dark, { back: true });
    box(s - 0.85, s + 0.75, 0.14, 0.68, 0.34, 0.42, C.wood, C.wood, { back: true });
    box(s + 0.75, s + 0.8, 0.16, 0.66, 0.34, 1.05, C.rim, C.rim, { back: true });
    for (let i = 0, y = 0.42; i < 5; i++) {
      const [half, tall] = [0.72 - 0.09 * hash(n, i, 9), 0.1 + 0.12 * hash(n, i, 10)];
      box(s - half, s + half - 0.06, 0.18 + 0.05 * hash(i, n, 11), 0.64, y, y + tall, pick(C.card, hash(n, i, 12)), undefined, { back: true });
      y += tall + 0.01;
    }
  },
  scooter: drawScooter,
};

const spotOf = ({ s, wall: { a, ux, uz, nx, nz } }, unit) => (along, out) => [a[0] + ((s + along) * ux + out * nx) / unit, a[1] + ((s + along) * uz + out * nz) / unit];

/**
 * Draws them into a `batch` of region.js. `level(x, z)` is the height of the ground. Returns what was drawn as
 * { x, z, radius } in units and metres, as addGoods() does.
 */
export function addBacks(batch, backs, { unit, vertical, level }) {
  const drawn = [],
    // Too many are thinned out evenly, so that no house is left without.
    share = Math.min(1, BACKS_CAP / backs.reduce((sum, { kind }) => sum + COST[kind], 1));
  for (const [i, item] of backs.entries()) {
    if (Math.floor((i + 1) * share) === Math.floor(i * share)) continue;
    const { kind, s, wall, n } = item,
      [long, deep] = BACKS[kind],
      at = spotOf(item, unit),
      heights = [-0.5, 0, 0.5].flatMap((k) => [0.05, deep].map((out) => level(...at(k * long, out)))),
      foot = Math.max(...heights);
    if (foot - Math.min(...heights) > 0.3 * vertical) continue; // it would slide down the hill
    const turned = (along, out, rings, sides) => {
      const [x, z] = at(along - s, out);
      addTurned(batch, x, z, rings.map(([y, r, tone]) => [foot + y * vertical, r / unit, tone]), sides);
    };
    draw[kind](wallPen(batch, { ...wall, foot }, { unit, vertical }), s, n, turned);
    const [x, z] = at(0, deep / 2);
    drawn.push({ kind, x, z, radius: Math.hypot(long, deep) / 2 });
  }
  return drawn;
}
