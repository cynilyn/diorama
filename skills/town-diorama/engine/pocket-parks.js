// Pocket parks: a rest under an open roof, machines to exercise on, benches and a few trees on a spare
// corner between the houses, as Korean quarters have them. maker/town.mjs finds the corners. Drawn with the
// pen of neighborhood.js, in metres: u along the street, and v away from it.
import * as T from "three";
import { signedArea } from "./block-paving.js";

const C = Object.fromEntries(Object.entries({
  paving: "#d8cdb6", rubber: "#a9674f", moss: "#7f9468", kerb: "#b9b3a6", wood: "#a5754c", beam: "#7a5238", shingle: "#6b5547",
  white: "#eceee8", dark: "#4a5350", soil: "#6b5139", cover: "#647443",
  earth: "#bfa983", stone: "#a49c8d", rock: "#8d8a83", totem: "#9a7350", face: "#c49a6c", hat: "#3a3733", rouge: "#a8483a",
}).map(([name, hex]) => [name, new T.Color(hex)]));
/** The colour of the posts of the machines, one for each park. */
const POSTS = ["#5f86a8", "#6f9a63", "#8f7bab"].map((hex) => new T.Color(hex));
const LEAVES = ["#4b7a3a", "#5d8a40", "#3d6b3a"].map((hex) => new T.Color(hex)),
  BLOOMS = ["#e7a3b0", "#e8c65a", "#f2ead8"].map((hex) => new T.Color(hex));
export const paving = C.paving,
  trodden = C.earth; // the ground below the old tree of a village
const tau = 2 * Math.PI;
const LARGEST = 0.02, // square units, 450 m². A larger park has a pavilion and more, see neighborhood.js
  CORNER = 0.0031; // 70 m². What is smaller is a bed with a tree on a corner

/** The rectangle of a pocket park as { x, z, c, s, long, deep } with its sides in units, v leading away from the closest of `roads`. Null for any other park. */
export const pocketOf = (area, roads) => (isCorner(area) ? null : rectOf(area, roads));
/** The same of a green corner, which is smaller. */
export const cornerOf = (area, roads) => (isCorner(area) ? rectOf(area, roads) : null);
/** Whether a park is as small as a pocket park, whatever its outline. */
export const isPocket = (area) => !isCorner(area) && Math.abs(signedArea(area.rings[0])) <= LARGEST;
export const isCorner = ({ kind, rings }) => kind === "park" && Math.abs(signedArea(rings[0])) <= CORNER;
function rectOf({ rings: [ring] }, roads) {
  const closed = ring.length === 5 && ring[0].every((n, k) => n === ring[4][k]),
    p = closed ? ring.slice(0, 4) : ring;
  if (p.length !== 4 || Math.abs(signedArea(p)) > LARGEST) return null;
  const middle = [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / 4),
    side = (i) => {
      const [a, b] = [p[i], p[(i + 1) % 4]];
      return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l: Math.hypot(b[0] - a[0], b[1] - a[1]) };
    },
    toRoad = ([x, z]) => {
      let least = Infinity;
      for (const { p: line, kind } of roads) {
        if (kind === "path" || kind === "rail") continue;
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]],
            [dx, dz] = [b[0] - a[0], b[1] - a[1]],
            t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
          least = Math.min(least, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
        }
      }
      return least;
    };
  // One of the two longer sides is the front.
  const sides = [0, 1, 2, 3].map(side),
    along = sides[0].l + sides[2].l >= sides[1].l + sides[3].l ? [0, 2] : [1, 3],
    [front, back] = toRoad(sides[along[0]].at) <= toRoad(sides[along[1]].at) ? along : along.toReversed(),
    [f, b] = [sides[front], sides[back]],
    deep = Math.hypot(b.at[0] - f.at[0], b.at[1] - f.at[1]),
    [nx, nz] = [(b.at[0] - f.at[0]) / deep, (b.at[1] - f.at[1]) / deep];
  // The pen has v = (-s, c).
  return { x: middle[0], z: middle[1], c: nz, s: -nx, long: (f.l + b.l) / 2, deep };
}

/** Tells of all pocket parks and corners of a map whether (x, z) lies within `metres` of one, whatever part of the town draws it. */
export function smallGreens({ areas, roads }, unit) {
  const all = areas.filter(({ kind }) => kind === "park").map((area) => rectOf(area, roads)).filter(Boolean);
  return (x, z, metres = 0) => all.some(({ x: u, z: v, c, s, long, deep }) => {
    const dx = x - u,
      dz = z - v,
      reach = (long + deep) / 2 + metres / unit; // beyond this along an axis it is far, however it is turned
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) return false;
    return Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - long / 2), Math.max(0, Math.abs(dz * c - dx * s) - deep / 2)) * unit <= metres;
  });
}

/** The metres of a pocket park between its kerbs, along its street and away from it. */
export const pocketSize = ({ long, deep }, unit) => [long, deep].map((n) => n * unit - 0.5);
/** Where its shelter stands and how large that is, where that ends, and the place of the lamp, for drawPocket(). */
function planPocket(L, W, n) {
  const flip = n < 0.5 ? 1 : -1, // which end has the shelter
    half = Math.min(2.7, W / 2 - 0.9),
    at = L / 2 - half - 0.5,
    from = -at + half + 0.8; // as if the shelter were on the left
  return { flip, half, at, from, lamp: [flip * from, 0.7 - W / 2] };
}
/** Where the old tree of a village stands in its park, how wide its crown is, and the place of the lamp, for drawElder(). */
function planElder(L, W, n) {
  const flip = n < 0.5 ? 1 : -1,
    crown = Math.min(6, W / 2 + 0.6, L / 3);
  return { flip, crown, at: Math.min(L / 2 - crown, L / 5), lamp: [flip * (L / 2 - 0.9), 0.7 - W / 2] };
}
/** The points of a map below the lamps of its pocket parks. `noise` is that of region-facades.js. */
export const pocketLamps = ({ areas, roads }, unit, noise) => areas.filter(({ kind }) => kind === "park").flatMap((area) => {
  const o = pocketOf(area, roads);
  if (!o) return [];
  const [u, v] = (area.elder ? planElder : planPocket)(...pocketSize(o, unit), noise(o.x, o.z)).lamp;
  return [[o.x + (u * o.c - v * o.s) / unit, o.z + (u * o.s + v * o.c) / unit]];
});

/** A deck to sit on in the shade of a roof on four posts, `half` metres to its eaves. */
function shelter(p, half, compact) {
  const deck = half - 0.75;
  p.box(0, 0, 2 * deck, 2 * deck, 0, 0.42, C.beam, C.wood);
  for (const u of [-1, 1]) for (const v of [-1, 1]) p.box(u * (deck - 0.12), v * (deck - 0.12), 0.2, 0.2, 0, 2.5, C.beam);
  if (!compact) for (const side of [-1, 1]) {
    p.box(0, side * (deck - 0.12), 2 * deck, 0.14, 2.3, 2.5, C.beam);
    p.box(side * (deck - 0.12), 0, 0.14, 2 * deck, 2.3, 2.5, C.beam);
  }
  p.move(0, 0, Math.PI / 4).roof(0, 0, half * Math.SQRT2, 2.45, 3.7, 4, C.shingle);
}
/** A post with a plain board that tells how to use a machine, and a cap. */
function board(p, tone) {
  for (const u of [-0.24, 0.24]) p.box(u, 0, 0.1, 0.16, 0, 1.85, tone);
  p.box(0, 0, 0.4, 0.06, 0.75, 1.75, C.white);
  p.box(0, 0, 0.66, 0.26, 1.85, 2, tone);
}
/** On phones, `compact`, they have a few bars less. */
const MACHINES = [
  /** To walk on air: a frame on both sides and two plates that swing. */
  function walker(p, tone, compact) {
    board(p, tone);
    for (const side of [-1, 1]) {
      if (compact) {
        p.bar([0, 1.25, 0], [side * 1.5, 1.25, 0], 0.1, C.white);
        p.box(side * 1.5, 0, 0.1, 0.5, 0, 1.3, C.white);
        p.box(side * 0.9, 0, 0.5, 0.3, 0.2, 0.27, C.dark);
        continue;
      }
      for (const v of [-0.36, 0.36]) {
        p.bar([side * 0.3, 1.25, v], [side * 1.5, 1.25, v], 0.08, C.white);
        p.bar([side * 1.5, 1.25, v], [side * 1.5, 0, v * 0.6], 0.08, C.white);
      }
      for (const [v, u] of [[-0.14, 0.75], [0.14, 1.05]]) {
        p.bar([side * 0.9, 1.2, v], [side * u, 0.25, v], 0.05, C.white);
        p.box(side * u, v, 0.4, 0.16, 0.2, 0.27, C.dark);
      }
    }
  },
  /** Two wheels to turn with the arms. */
  function wheels(p, tone, compact) {
    p.box(0, 0, 0.2, 0.2, 0, 1.65, tone);
    for (const side of [-1, 1]) {
      const n = compact ? 5 : 8,
        rim = Array.from({ length: n }, (_, i) => [side * 0.34, 1.35 + 0.5 * Math.sin((i * tau) / n), 0.5 * Math.cos((i * tau) / n)]);
      rim.forEach((q, i) => p.bar(q, rim[(i + 1) % n], 0.06, C.white));
      if (!compact) for (const i of [0, 2]) p.bar(rim[i], rim[i + 4], 0.045, C.white);
      p.bar([0, 1.35, 0], [side * 0.34, 1.35, 0], 0.07, tone);
    }
  },
  /** Plates to turn the waist on, with a rail to hold. */
  function waist(p, tone, compact) {
    board(p, tone);
    for (const side of [-1, 1]) {
      if (compact) {
        p.box(side * 0.85, 0, 0.5, 0.5, 0.12, 0.2, C.dark);
        p.bar([side * 0.28, 1.15, 0], [side * 0.8, 1.15, 0], 0.08, C.white);
        continue;
      }
      p.prism(Array.from({ length: 8 }, (_, i) => [side * 0.85 + 0.28 * Math.cos((i * Math.PI) / 4), 0.28 * Math.sin((i * Math.PI) / 4)]), 0.12, 0.2, C.dark);
      for (const v of [-0.3, 0.3]) p.bar([side * 0.28, 1.15, 0], [side * 0.75, 1.15, v], 0.06, C.white);
      p.bar([side * 0.75, 1.15, -0.3], [side * 0.75, 1.15, 0.3], 0.06, C.white);
    }
  },
];
/** A tree in a square frame of stone. */
function bed(p) {
  p.box(0, 0, 1.7, 1.7, 0, 0.34, C.kerb);
  p.flat([[-0.68, -0.68], [0.68, -0.68], [0.68, 0.68], [-0.68, 0.68]], 0.36, C.soil);
}

/**
 * Draws a pocket park of `L` by `W` metres. `n` from 0 to 1 tells its own look. Returns the `trees` and `shrubs` as
 * [u, v, radius, tone or null], the `benches` as [u, v, turn] and the place of the `lamp`, all in metres.
 */
export function drawPocket(p, L, W, n, compact) {
  const [l, w] = [L / 2, W / 2],
    { flip, half, at, from, lamp } = planPocket(L, W, n),
    wide = L >= 14, // room for all of it
    trees = [],
    shrubs = [],
    benches = [];
  shelter(p.move(-flip * at, Math.min(0.4, w - half - 0.3)), half, compact);
  const room = l - 0.6 - from;
  if (wide) {
    const count = Math.max(2, Math.min(4, Math.floor((room - 2) / 3.6))),
      span = count * 3.6,
      middle = l - 0.6 - span / 2,
      v = Math.max(1 - w + 1.2, -w * 0.35),
      depth = 2.6;
    p.flat([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [flip * middle + (a * span) / 2, v + (b * depth) / 2]), 0.05, n * 7 % 1 < 0.5 ? C.rubber : C.moss);
    const tone = POSTS[Math.floor(n * 97) % POSTS.length];
    for (let i = 0; i < (compact ? 2 : count); i++)
      MACHINES[(i + Math.floor(n * 31)) % MACHINES.length](p.move(flip * (middle + (i - (count - 1) / 2) * 3.6), v), tone, compact);
    for (let u = from + 1; u < l - 1.6; u += 5.2) trees.push([flip * u, w - 1.15, 2.1 + 0.5 * ((n * 13 + u) % 1), null]);
    for (let u = from + 3.6; u < l - 2; u += 5.2) benches.push([flip * u, w - 0.95, 0]);
  } else {
    trees.push([flip * (l - 1.2), w - 1.2, 2.2, null]);
    benches.push([flip * (l - 1.6), 0.6 - w + 0.9, Math.PI]);
  }
  for (const [u, v] of trees) bed(p.move(u, v));
  // Low shrubs along the ends, which are the fences of the neighbours. Who walks by in twos comes close, and there may be a street behind as well.
  if (!compact) for (const side of [-1, 1])
    for (let v = 1.6 - w; v < w - 1.2; v += 0.85) {
      const own = Math.abs(Math.sin(v * 91.7 + side * 13 + n * 57)) % 1;
      shrubs.push([side * (l - 0.35), v, own > 0.72 ? 0.36 : 0.46, own > 0.72 ? BLOOMS[Math.floor(n * 53) % 3] : LEAVES[Math.floor(own * 40) % 3]]);
    }
  return { trees, shrubs, benches, lamp };
}

/** A post with a carved face under a hat, as a pair of them guards the way into a village. */
function totem(p, hat, compact) {
  p.box(0, 0, 0.36, 0.34, 0, 2.3, C.totem);
  p.box(0, -0.15, 0.32, 0.1, 1.45, 2.15, C.face);
  p.box(0, 0, 0.62, 0.5, 2.3, 2.4, hat);
  p.box(0, 0, 0.36, 0.34, 2.4, 2.7, hat);
  if (compact) return;
  for (const u of [-0.08, 0.08]) p.box(u, -0.21, 0.08, 0.04, 1.88, 1.97, C.hat);
  p.box(0, -0.23, 0.07, 0.08, 1.68, 1.88, C.totem);
  p.box(0, -0.21, 0.18, 0.04, 1.54, 1.61, C.rouge);
}
/** A pole with a wooden duck on top. */
function perch(p, high) {
  p.box(0, 0, 0.12, 0.12, 0, high, C.totem);
  p.box(0, 0, 0.62, 0.2, high, high + 0.2, C.face);
  p.box(0.3, 0, 0.12, 0.12, high + 0.2, high + 0.4, C.face);
  p.box(0.42, 0, 0.16, 0.08, high + 0.3, high + 0.37, C.totem);
}

/**
 * Draws the shade of a village by `L` by `W` metres: an old tree within a ring of stone, decks to sit on, the stone
 * with the name of the village at the street, and in about half of them a pair of guardian posts and poles with ducks.
 * Returns the same as drawPocket().
 */
export function drawElder(p, L, W, n, compact) {
  const [l, w] = [L / 2, W / 2],
    { flip, crown, at, lamp } = planElder(L, W, n),
    shrubs = [],
    ring = Math.min(1.9, w - 1.4),
    sides = compact ? 8 : 12,
    round = (r) => Array.from({ length: sides }, (_, i) => [r * Math.cos((i * tau) / sides), r * Math.sin((i * tau) / sides)]),
    tree = p.move(-flip * at, 0.2);
  tree.prism(round(ring), 0, 0.5, C.stone, C.kerb);
  tree.flat(round(ring - 0.35), 0.52, C.soil);
  // The decks stand clear of the ring, in the shade.
  const deck = (u, v, wide, deep) => {
    const q = p.move(u, v);
    q.box(0, 0, wide, deep, 0.34, 0.46, C.beam, C.wood);
    for (const a of [-1, 1]) for (const b of [-1, 1]) q.box(a * (wide / 2 - 0.12), b * (deep / 2 - 0.12), 0.12, 0.12, 0, 0.34, C.beam);
  };
  const beside = flip * (ring + 1.6 - at);
  deck(beside, 0.6, 2.2, 1.8);
  if (L >= 17) deck(beside + flip * 2.8, 0.9, 2.2, 1.8);
  // The stone lies on a low base at the end with the lamp, a little rough.
  const stone = p.move(flip * (l - 2.4), 0.9 - w);
  stone.box(0, 0, 1.5, 0.7, 0, 0.25, C.kerb);
  stone.prism([[-0.55, -0.2], [0.5, -0.24], [0.6, 0.1], [0.2, 0.24], [-0.5, 0.2]], 0.25, 1.45, C.rock);
  stone.prism([[-0.38, -0.16], [0.36, -0.2], [0.4, 0.06], [-0.34, 0.16]], 1.45, 1.75, C.rock);
  if (n * 7 % 1 < 0.55 && L >= 13) {
    totem(p.move(flip * (l - 4.4), 0.8 - w), C.hat, compact);
    totem(p.move(flip * (l - 5.4), 0.8 - w), C.rouge, compact);
    perch(p.move(flip * (l - 0.8), w - 0.8), 4.6);
    if (!compact) perch(p.move(flip * (l - 1.6), w - 0.7, 0.5), 3.9);
  }
  // Low flowers at the back, where a wall or a field begins.
  if (!compact) for (let u = 0.8 - l; u < l - 2.4; u += 0.9) {
    const own = Math.abs(Math.sin(u * 91.7 + n * 57)) % 1;
    if (own > 0.25) shrubs.push([flip * u, w - 0.4, 0.3 + 0.1 * own, own > 0.75 ? BLOOMS[Math.floor(n * 53) % 3] : LEAVES[Math.floor(own * 40) % 3]]);
  }
  return { trees: [[-flip * at, 0.2, crown, null]], shrubs, benches: [[beside, w - 1.1, 0]], lamp };
}

/**
 * Draws a green corner of `L` by `W` metres: a bed within a low rim of stone, with a tree or two, clipped shrubs and
 * flowers at the side of the street. The rim goes down to `foot`. Returns its `trees` and `shrubs` as drawPocket() does. Some have a seat of wood on the rim.
 */
export function drawCorner(p, L, W, n, foot, compact) {
  const [l, w] = [L / 2 - 0.1, W / 2 - 0.1],
    rim = 0.24,
    high = 0.36,
    trees = [],
    shrubs = [];
  for (const side of [-1, 1]) {
    p.box(0, side * (w - rim / 2), 2 * l, rim, foot, high, C.kerb);
    p.box(side * (l - rim / 2), 0, rim, 2 * (w - rim), foot, high, C.kerb);
  }
  p.flat([[-l + rim, -w + rim], [l - rim, -w + rim], [l - rim, w - rim], [-l + rim, w - rim]], high - 0.06, C.cover);
  if (n > 0.45) p.box(0, -w + 0.2, Math.min(2.4, l), 0.44, high, high + 0.08, C.beam, C.wood);
  const flip = n * 5 % 1 < 0.5 ? 1 : -1,
    big = L > 6.6 && W > 4;
  trees.push([flip * (big ? l - 2 : 0.3), 0.35, big ? 1.9 : 1.7 + 0.4 * n, null]);
  if (big) trees.push([-flip * (l - 1.7), 0.2, 1.6, null]);
  // Rows from the wall to the street, the flowers in front.
  const step = compact ? 1.5 : 0.85,
    across = Math.max(1, Math.floor((2 * (l - 0.7)) / step));
  for (let i = 0; i <= across; i++) {
    const u = -l + 0.7 + (2 * (l - 0.7) * i) / across,
      own = Math.abs(Math.sin(u * 91.7 + n * 57)) % 1;
    shrubs.push([u, w - 0.65, 0.5 + 0.1 * own, LEAVES[Math.floor(own * 40) % 3]]);
    if (compact) continue;
    if (own < 0.7) shrubs.push([u + 0.2 * (own - 0.5), -w + 0.75 + 0.25 * own, 0.3, own < 0.42 ? BLOOMS[Math.floor(n * 53) % 3] : LEAVES[Math.floor(own * 70) % 3]]);
    if (own > 0.5) shrubs.push([u, 0.3 * w * (own - 0.75), 0.34, LEAVES[Math.floor(own * 90) % 3]]);
  }
  return { trees, shrubs, high };
}
