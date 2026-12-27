import * as T from "three";
import { districtToy, lookAt } from "./park-props.js";
import { stadium } from "./plan-geometry.js";

// Playgrounds of five kinds, each on a ground of its own: logs to climb on, a rubber hill, a net,
// a tower with a slide, and a pit of sand. No map tells which one a place has, so that this is
// invented; next to each other are always different ones. Each keeps to one quiet colour beside the
// tones of sand, wood and steel. All is drawn with the pen of neighborhood.js, in metres.

const paint = (list) => Object.fromEntries(Object.entries(list).map(([name, hex]) => [name, new T.Color(hex)]));
const C = paint({
  wood: "#a5754c", log: "#8f6b48", steel: "#c3c8c1", rope: "#6d6a60", dark: "#4a5350", stone: "#b9b0a0",
  sand: "#d9c8a0", chips: "#b08f6c", leaf: "#5d7f55",
});
/** The rubber of the ground, a second tone of it, and the one colour of a place. */
const PALETTES = [
  { ground: "#c6a184", pool: "#b58a6d", accent: "#7f8f63" }, // clay and olive
  { ground: "#d2c3a1", pool: "#bfa982", accent: "#a9654c" }, // sand and brick
  { ground: "#b3b396", pool: "#c9c5a8", accent: "#b98d4a" }, // sage and ochre
  { ground: "#bdb4a4", pool: "#a99f8f", accent: "#657f88" }, // stone and slate
].map(paint);
/** `soft` ground is loose, with a kerb of timber, and `round` one has no corners. */
const DESIGNS = [
  { id: "logs", ground: C.chips, soft: true, round: true },
  { id: "tower" },
  { id: "hill", round: true },
  { id: "sandpit", ground: C.sand, soft: true },
  { id: "net", round: true },
];
export const designs = DESIGNS.map(({ id }) => id);
const CELL = 0.35; // units, 52 m: of all sizes the one with the fewest twins within 100 m on the three maps

/** How the playground at a place looks: the same one each time, and another one next to it. */
export function playStyle(x, z) {
  const [i, j] = [x, z].map((n) => Math.floor(n / CELL));
  const pick = (list, a, b) => list[(((a * i + b * j) % list.length) + list.length) % list.length];
  const design = pick(DESIGNS, 1, 2),
    palette = pick(PALETTES, 1, 1);
  return { ...palette, ...design, ground: design.ground ?? palette.ground, extra: Math.abs(3 * i + j) % 3, district: lookAt(x, z).id };
}
/** The outline of an invented one of `L` by `W` metres around its middle. */
export function playOutline({ round }, L, W, compact) {
  const [a, b] = [L / 2, W / 2];
  return round ? stadium(L, W, compact ? 3 : 5) : [[-a, -b], [a, -b], [a, b], [-a, b]];
}

const circle = (r, n) => Array.from({ length: n }, (_, i) => {
  const t = ((i + 0.5) * 2 * Math.PI) / n;
  return [Math.cos(t) * r, Math.sin(t) * r];
});

/** A slide from `top` metres down over `far` metres along u. */
function slide(p, top, far, half, color) {
  const chute = (v, w, lift) => [[0, top + lift, v - w], [0, top + lift, v + w], [far, 0.15 + lift, v + w], [far, 0.15 + lift, v - w]];
  p.slope(chute(0, half, 0), color);
  p.slope(chute(0, half, 0), color, true);
  for (const side of [-half, half]) p.slope(chute(side, 0.08, 0.26), color);
}
const PIECES = {
  /** Round timber to climb over, and a beam to balance on. */
  logs(p, r, compact) {
    const posts = [[-2.4, -1.1, 2.3], [-1.2, 1.2, 3], [0.4, -0.9, 2.6], [1.6, 1, 1.9], [-0.4, 0.2, 1.4]].slice(0, compact ? 4 : 5);
    for (const [u, v, h] of posts) p.box(u, v, 0.28, 0.28, 0, h, C.log, C.wood);
    const bars = [[0, 1, 1.7], [1, 2, 2], [2, 3, 1.5]];
    for (const [i, j, h] of bars) p.bar([posts[i][0], h, posts[i][1]], [posts[j][0], h - 0.3, posts[j][1]], 0.22, C.wood);
    if (compact) return;
    p.bar([-2.4, 0.9, -1.1], [0.4, 1.1, -0.9], 0.2, C.wood);
    for (const [u, v, h] of [[2.4, -0.2, 0.55], [3, -0.9, 0.4], [3.6, -0.3, 0.3]]) p.box(u, v, 0.55, 0.55, 0, h, C.log, C.wood);
  },
  /** A deck under a small roof, with a slide and steps. */
  tower(p, r, compact, { accent }) {
    if (compact) p.box(-0.6, 0, 1.8, 1.8, 0, 1.6, C.wood);
    else {
      for (const u of [-1.5, 0.3]) for (const v of [-0.9, 0.9]) p.box(u, v, 0.16, 0.16, 0, 3.2, C.log);
      p.box(-0.6, 0, 2, 2, 1.42, 1.6, C.wood);
      for (const v of [-0.9, 0.9]) p.box(-0.6, v, 1.8, 0.08, 1.9, 2.3, accent);
      for (const [u, h] of [[-1.9, 1.05], [-2.4, 0.55]]) p.box(u, 0, 0.5, 1.1, 0, h, C.wood);
    }
    if (compact) p.box(-0.6, 0, 0.3, 0.3, 1.6, 3.2, C.log);
    p.roof(-0.6, 0, 1.75, 3.1, 4.1, 4, accent);
    slide(p.move(0.4, 0), 1.6, 3.4, 0.45, C.steel);
  },
  /** A hill of rubber with a slide set into it. */
  hill(p, r, compact, { pool }) {
    const n = compact ? 7 : 11,
      wide = Math.min(r, 3.6),
      h = wide * 0.36,
      [low, top] = [circle(wide, n), circle(wide * 0.45, n)];
    low.forEach((a, i) => {
      const k = (i + 1) % n;
      p.slope([[a[0], 0, a[1]], [low[k][0], 0, low[k][1]], [top[k][0], h, top[k][1]], [top[i][0], h, top[i][1]]], pool);
    });
    p.slope(top.map(([u, v]) => [u, h, v]), pool);
    slide(p.move(wide * 0.35, 0), h + 0.25, wide * 0.75, 0.5, C.steel);
    if (compact) return;
    for (const v of [-0.7, 0.7]) p.box(-wide * 0.2, v, 0.12, 0.12, h, h + 1, C.log);
    p.bar([-wide * 0.2, h + 0.95, -0.7], [-wide * 0.2, h + 0.95, 0.7], 0.12, C.wood);
    p.bar([-wide * 0.2, h + 0.6, 0], [-wide * 0.95, 0.2, 0], 0.09, C.rope);
  },
  /** Ropes from a mast to the ground, with rings of rope between them. */
  net(p, r, compact, { accent }) {
    const n = compact ? 4 : 6,
      wide = Math.min(r, 3.4),
      h = wide * 1.3;
    p.box(0, 0, 0.24, 0.24, 0, h + 0.3, accent);
    const at = (k) => circle(wide * k, n).map(([u, v]) => [u, h * (1 - k), v]);
    const legs = at(1);
    for (const leg of legs) p.bar([0, h, 0], leg, 0.11, C.rope);
    for (const k of compact ? [0.62] : [0.4, 0.74]) at(k).forEach((q, i, ring) => p.bar(q, ring[(i + 1) % n], 0.09, C.rope));
  },
  /** A play house and a short slide at the edge of the sand. */
  sandpit(p, r, compact, { accent }) {
    const side = Math.min(1.6, r - 1);
    p.box(-1.2, -side + 0.5, 1.7, 1.5, 0, 1.3, C.wood);
    p.roof(-1.2, -side + 0.5, 1.5, 1.25, 2.1, 4, accent);
    p.box(1.6, side - 0.3, 1, 0.9, 0, 0.9, C.log, C.wood);
    slide(p.move(2.1, side - 0.3), 0.9, 1.9, 0.4, C.steel);
    if (compact) return;
    p.box(-1.2, -side + 1.27, 0.5, 0.06, 0, 0.95, C.dark);
    for (const [u, v] of [[0.6, 0.2], [-1.6, 1.5]]) p.box(u, v, 0.5, 0.5, 0, 0.28, C.stone);
  },
};
function rider(p, tint) {
  p.box(0, 0, 0.22, 0.22, 0, 0.35, C.dark); // the spring
  p.box(0, 0, 0.9, 0.34, 0.35, 0.8, tint);
  p.box(0.42, 0, 0.26, 0.3, 0.8, 1.15, tint);
}
function swings(p, tint, compact, basket) {
  for (const u of [-2.4, 2.4]) for (const v of [-1.1, 1.1]) p.bar([u, 0, v], [u, 2.7, 0], 0.16, tint);
  p.bar([-2.6, 2.7, 0], [2.6, 2.7, 0], 0.18, tint);
  if (basket) {
    p.prism(circle(0.75, compact ? 6 : 9).map(([u, v]) => [u, v + 0.2]), 0.5, 0.62, C.rope);
    for (const u of [-0.7, 0.7]) p.bar([u * 1.4, 2.65, 0], [u, 0.6, 0.2], 0.07, C.steel);
    return;
  }
  // Caught at different points of their arc.
  for (const [u, v, h] of [[-1.1, 0.7, 0.6], [1.1, -0.3, 0.45]]) {
    p.box(u, v, 0.7, 0.35, h, h + 0.1, C.dark);
    for (const side of compact ? [0] : [-0.3, 0.3]) p.bar([u + side, 2.65, 0], [u + side, h + 0.1, v], 0.07, C.steel);
  }
}
function seesaw(p, tint) {
  p.box(0, 0, 0.45, 0.5, 0, 0.55, C.dark);
  p.bar([-1.8, 0.35, 0], [1.8, 0.95, 0], 0.26, tint);
}
function roundabout(p, tint, compact) {
  p.prism(circle(1.35, compact ? 6 : 10), 0.1, 0.36, C.steel, C.stone);
  p.bar([-1.1, 0.95, 0], [1.1, 0.95, 0], 0.13, tint);
  if (!compact) p.bar([0, 0.95, -1.1], [0, 0.95, 1.1], 0.13, tint);
}
function seat(p) {
  p.box(0, 0, 1.8, 0.5, 0, 0.45, C.wood);
}

/** The main piece of a playground of `L` by `W` metres and what stands beside it. */
export function playground(p, L, W, compact, style) {
  const { id, pool, soft, accent } = style,
    small = L < 8 || W < 5,
    r = W / 2 - 0.6,
    left = Math.min(0, 4 - L / 2); // the middle of the main piece
  // Where the ground is loose, only the way in is paved; else a second tone lies below the piece.
  if (!soft) p.flat(circle(Math.min(r, L / 2 - 0.3, 3.9), compact ? 8 : 16).map(([u, v]) => [u + (small ? 0 : left), v]), 0.05, pool);
  if (small) {
    rider(p.move(-L * 0.18, 0, L), accent);
    return rider(p.move(L * 0.18, 0, W), C.wood);
  }
  PIECES[id](p.move(left, 0), r, compact, style);
  if (L < 15) return;
  const q = p.move(L / 2 - 4, W > 9 ? -W * 0.14 : 0);
  if (style.extra === 2) {
    roundabout(q.move(-0.8, 0), accent, compact);
    if (W > 6) seesaw(q.move(1.2, W > 9 ? 2.6 : 0, 1.2), C.wood);
  } else swings(q, style.extra ? C.wood : C.steel, compact, style.extra === 1);
}
/** The timber that keeps loose ground in, along its outline. */
export const playKerb = (p, outline) => p.line(outline, 0.32, 0.18, C.log, true);
/**
 * Smaller things around them, for when there is room and time left. An `own` ground is not on the
 * map and ends where these do, so that it has an edge as well.
 */
export function playgroundProps(p, L, W, compact, style, own) {
  const { accent, pool, soft, id, extra, district } = style,
    props = [];
  if (L < 8 || W < 5) return props;
  // The tower alone has a fence, low and open on one side.
  const [l, w] = [L - 0.5, W - 0.5];
  if (own && soft) props.push(() => playKerb(p, playOutline(style, l, w, compact)));
  else if (own && id === "tower" && !compact)
    props.push(() => {
      p.box(0, -w / 2, l, 0.1, 0.35, 0.8, C.wood);
      for (const side of [-1, 1]) p.box((side * l) / 2, 0, 0.1, w, 0.35, 0.8, C.wood);
    });
  if (W < 9) return props;
  const free = [(L < 15 ? 0.3 : -0.02) * L, W / 2 - 1.7];
  if (extra !== 1) props.push(() => rider(p.move(free[0], free[1], 0.5), accent));
  else if (L >= 18) props.push(() => seesaw(p.move(free[0], free[1], 0.2), accent));
  if (L >= 15 && !soft && extra !== 2) props.push(() => districtToy(p.move(L / 2 - 3.6, W / 2 - 1.9), { id: district, accent, trim: pool }));
  if (!compact) props.push(() => [-1, 1].forEach((side) => seat(p.move(side * 1.3 + 1, 0.8 - W / 2))));
  return props;
}
