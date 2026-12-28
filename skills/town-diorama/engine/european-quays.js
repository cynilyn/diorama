// The quays of an old European town: walls of stone with a coping, and on the setts behind it lanterns,
// benches, tubs of flowers, barrels and the tables of cafés. Rowing boats lie there, and here and there a
// barge that somebody lives on. quays.js tells where all of it goes, and draws those of the other theme.
import { PETAL } from "./petals.js";
import * as T from "three";
import { addBar } from "./bars.js";
import { drawBike } from "./european-bikes.js";
import { BACK, sitters } from "./neighborhood-life.js";
import { reserved } from "./street-lamps.js";

const tone = (hex) => new T.Color(hex);
export const stone = { wall: tone("#9c8f7b"), slab: tone("#b3a894"), kerb: tone("#cdc2ac"), paint: "#b0a591" };
const iron = tone("#2b3134"),
  wood = tone("#7d5a40"),
  dark = tone("#5a4030"),
  plank = tone("#b08a5e"),
  bulb = tone("#fff0cf"),
  white = tone("#f1ecdf"),
  glass = tone("#3d5560"),
  leaf = tone("#5d7f44"),
  tub = tone("#8a7a64"),
  blooms = ["#d9657f", "#e6c65f", "#cf5b4f", "#a58bc0"].map(tone),
  cloths = ["#efe6d0", "#9a3f33", "#3f6b4a", "#efe6d0"].map(tone),
  boots = ["#34597a", "#3f6b4a", "#8c3a30", "#e8e0cc", "#5a4030"].map(tone),
  sailcloth = ["#9c4a30", "#8a3d2b", "#b0663c", "#e6dcc0"].map(tone);

/** Metres from the edge of a quay to its lanterns. One stands in the middle of each piece that is longer than `LONG`. */
const POST = 1.5,
  LONG = 9,
  REACH = 6; // metres that one lights, so that the water before it stays dark
/** The points of the map below the lanterns of `quays`, each with its reach. */
export const quayLamps = (quays, unit) => quays.flatMap(({ pieces }) => pieces.flatMap(([a, b]) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    q = [(a[0] + b[0]) / 2 - (((b[1] - a[1]) / l) * POST) / unit, (a[1] + b[1]) / 2 + (((b[0] - a[0]) / l) * POST) / unit];
  return l * unit > LONG && !reserved(...q) ? [[...q, REACH]] : [];
}));

const KINDS = [["table", 0.34], ["bench", 0.56], ["bikes", 0.69], ["flowers", 0.85], ["barrels", 0.94]],
  CHAIR = 0.95; // metres from the middle of a table to that of a chair
/** Where something stands on a piece of a quay, as { kind, s, t, x, z }. The people below know their seats from it. */
function spotsOf({ at, metres, deepest, pick }) {
  const spots = [];
  if (deepest < 5) return spots;
  for (let s = 2.6; s < metres - 2; s += 5.2) {
    if (Math.abs(s - metres / 2) < 1.8 || [-1.5, 1.5].some((k) => reserved(...at(s + k, 3)))) continue;
    const [x, z] = at(s, 0),
      luck = pick(x, z, 31),
      kind = KINDS.find(([, below]) => luck < below)?.[0];
    if (kind) spots.push({ kind, s, t: 2.9 + 0.8 * pick(x, z, 32), x, z });
  }
  return spots;
}

/**
 * Who sits at the tables and on the benches of a piece, for crowdMesh(). `way` is the direction of its edge, and
 * `top` the height of the slab. Most tables have guests, and who sits on a bench looks over the water.
 */
export function guestsOf({ at, way: [u, v], top, metres, deepest, pick }) {
  const guests = [],
    sit = (s, t, ux, uz, look) => {
      const [x, z] = at(s, t);
      guests.push({ x, z, y: top, ux, uz, look, sits: true });
    };
  for (const { kind, s, t, x, z } of spotsOf({ at, metres, deepest, pick })) {
    const luck = pick(x, z, 35);
    if (kind === "table") {
      if (luck < 0.85) for (const side of luck < 0.6 ? [-1, 1] : [luck < 0.72 ? -1 : 1]) sit(s + side * (CHAIR + BACK), t, -side * u, -side * v, pick(x, z, 38 + side));
    } else if (kind === "bench" && luck < 0.7) for (const { u: along, look } of sitters(pick(x, z, 36))) sit(s + along, t + BACK, v, -u, look);
  }
  return guests;
}

/** What stands on a piece of a quay `metres` long: `at(s, t)` is s metres along the edge and t behind it. */
export function furnish({ batch, at, way: [u, v], box, up, top, unit, vertical, metres, deepest, pick }) {
  const post = (s, t, foot, high, wide, color, spec) => {
      const [x, z] = at(s, t);
      addBar(batch, [x, foot ? up(foot) : top, z], [x, up(high), z], wide / unit, color, spec);
    },
    round = (s, t, r) => Array.from({ length: 8 }, (_, i) => at(s + r * Math.cos((i * Math.PI) / 4), t + r * Math.sin((i * Math.PI) / 4)));
  for (let s = 4; s < metres - 1; s += 8) if (!reserved(...at(s, 0.9))) post(s, 0.9, 0, 0.6, 0.34, iron, { sides: 6, caps: "end" });
  if (metres > LONG && !reserved(...at(metres / 2, POST))) {
    // The same lantern as in the streets, see street-lamps.js.
    post(metres / 2, POST, 0, 3.4, 0.12, iron);
    box(metres / 2, POST, 0.34, 0.34, 0, 0.55, iron);
    box(metres / 2, POST, 0.38, 0.38, 3.38, 3.88, bulb, iron, -3);
    box(metres / 2, POST, 0.54, 0.54, 3.86, 3.97, iron);
  }
  for (const { kind, s, t, x, z } of spotsOf({ at, metres, deepest, pick })) {
    if (kind === "table") {
      // A table below an umbrella, with a chair on both sides.
      const cloth = cloths[Math.floor(pick(x, z, 33) * cloths.length)];
      batch.add(round(s, t, 0.45), up(0.68), up(0.76), 0.08, white, white, -1);
      post(s, t, 0, 2.7, 0.08, white);
      batch.add(round(s, t, 1.5), up(2.25), up(2.42), 0.17, cloth, cloth, -1);
      batch.add(round(s, t, 0.8), up(2.42), up(2.66), 0.24, cloth, cloth, -1);
      for (const way of [-1, 1]) {
        box(s + way * CHAIR, t, 0.44, 0.44, 0, 0.45, wood);
        box(s + way * 1.15, t, 0.06, 0.44, 0.45, 0.9, wood);
      }
    } else if (kind === "bench") {
      box(s, t, 1.9, 0.5, 0.38, 0.47, wood);
      box(s, t + 0.24, 1.9, 0.07, 0.55, 0.92, wood);
      for (const way of [-0.75, 0.75]) box(s + way, t + 0.05, 0.08, 0.46, 0, 0.9, iron);
    } else if (kind === "bikes") {
      // One or two that lean on their stands, along the edge.
      const wall = { a: at(0, 0), ux: u, uz: v, nx: v, nz: -u, foot: top };
      for (let k = 0; k < (pick(x, z, 33) < 0.6 ? 2 : 1); k++) drawBike(batch, wall, s + k * 0.3, -t - k * 0.75, pick(x, z, 34 + k), { unit, vertical });
    } else if (kind === "flowers") {
      const bloom = blooms[Math.floor(pick(x, z, 33) * blooms.length)];
      box(s, t, 1.1, 1.1, 0, 0.55, tub);
      batch.add(round(s, t, 0.58), up(0.5), up(0.86), 0.36, leaf, leaf, -1);
      for (const [a, b] of [[-0.25, -0.2], [0.24, 0.1], [-0.05, 0.3], [0.1, -0.32]]) box(s + a, t + b, 0.24, 0.24, 0.8, 1.02, bloom, bloom, PETAL);
    } else {
      for (const [a, b] of [[0, 0], [0.85, 0.2], [0.35, 0.85]]) batch.add(round(s + a, t + b, 0.38), top, up(0.95), 0.95, wood, plank, -1);
    }
  }
}

/** Metres of the boat that lies where `luck` and `share` are from 0 to 1. */
export const longOf = (luck, share) => (luck < 0.14 ? 10.5 + 2 * share : 4.4 + 1.8 * share);
/** Metres that a boat is wide. */
export const wideOf = (long) => (long > 9 ? 3 : long * 0.32);

/** A boat of `long` metres around x, z on the water at `y`, with its bow towards u, v. */
export function addBoat(batch, x, y, z, [u, v], long, { unit, vertical }, pick) {
  const wide = wideOf(long),
    boot = boots[Math.floor(pick(x, z, 41) * boots.length)],
    at = (s, t) => [x + (u * s * long - v * t * wide) / unit, z + (v * s * long + u * t * wide) / unit],
    up = (m) => y + m * vertical,
    barge = long > 9,
    hull = barge ? [[-0.5, -0.3], [-0.42, -0.5], [0.36, -0.5], [0.5, -0.12], [0.5, 0.12], [0.36, 0.5], [-0.42, 0.5], [-0.5, 0.3]] : [[-0.5, -0.32], [0.1, -0.5], [0.36, -0.28], [0.5, 0], [0.36, 0.28], [0.1, 0.5], [-0.5, 0.32]],
    rim = barge ? 1 : 0.5,
    box = (s0, s1, t, y0, y1, side, over = side, kind = -1) => batch.add([at(s0, -t), at(s1, -t), at(s1, t), at(s0, t)], up(y0), up(y1), y1 - y0, side, over, kind);
  batch.add(hull.map((q) => at(...q)), up(-0.3), up(rim - 0.14), rim + 0.16, boot, barge ? plank : dark, -1);
  hull.forEach((q, i) => {
    const [a, b] = [at(...q), at(...hull[(i + 1) % hull.length])];
    addBar(batch, [a[0], up(rim), a[1]], [b[0], up(rim), b[1]], 0.16 / unit, barge ? white : plank);
  });
  if (!barge) {
    for (const s of [-0.3, 0, 0.24]) box(s - 0.03, s + 0.03, 0.36, rim - 0.16, rim - 0.06, plank);
    return;
  }
  // The cabin has windows on both sides, and flowers on its roof.
  box(-0.32, 0.18, 0.34, rim - 0.14, rim + 0.75, boot);
  box(-0.3, 0.16, 0.345, rim + 0.75, rim + 1.15, glass);
  box(-0.33, 0.19, 0.37, rim + 1.15, rim + 1.3, white);
  box(-0.24, -0.16, 0.2, rim + 1.3, rim + 1.6, tub, leaf);
  box(0.02, 0.08, 0.24, rim + 1.3, rim + 1.46, tub);
  const bloom = blooms[Math.floor(pick(x, z, 42) * blooms.length)];
  box(0.025, 0.075, 0.22, rim + 1.46, rim + 1.6, bloom, bloom, PETAL);
}

/** A sloop of wood of `long` metres beside a pier, or an open boat for fishing with a small house. On some a brown sail hangs out to dry. */
export function addSloop(batch, x, y, z, [u, v], long, sails, { unit, vertical }) {
  const pick = (n) => { const o = Math.sin(x * 91.7 + z * 211.3 + n * 37.9) * 28411.7; return o - Math.floor(o); },
    of = (list, n) => list[Math.floor(pick(n) * list.length)],
    wide = long * 0.34,
    at = (s, t) => [x + (u * s * long - v * t * wide) / unit, z + (v * s * long + u * t * wide) / unit],
    up = (m) => y + m * vertical,
    hull = [[-0.5, -0.24], [-0.4, -0.42], [0.1, -0.5], [0.36, -0.34], [0.5, 0], [0.36, 0.34], [0.1, 0.5], [-0.4, 0.42], [-0.5, 0.24]],
    box = (s0, s1, t, y0, y1, side, over = side) => batch.add([at(s0, -t), at(s1, -t), at(s1, t), at(s0, t)], up(y0), up(y1), y1 - y0, side, over, -1),
    spar = (a, b, metres, tint) => { const [p, q] = [at(a[0], 0), at(b[0], 0)]; addBar(batch, [p[0], up(a[1]), p[1]], [q[0], up(b[1]), q[1]], metres / unit, tint); };
  batch.add(hull.map((q) => at(...q)), up(-0.3), up(0.72), 1, of(boots, 41), plank, -1);
  hull.forEach((q, i) => {
    const [a, b] = [at(...q), at(...hull[(i + 1) % hull.length])];
    addBar(batch, [a[0], up(0.82), a[1]], [b[0], up(0.82), b[1]], 0.18 / unit, dark);
  });
  if (!sails) {
    box(-0.34, -0.1, 0.24, 0.72, 2.05, white);
    box(-0.37, -0.07, 0.29, 2.05, 2.2, dark);
    box(0.1, 0.24, 0.2, 0.72, 1.05, tub);
    spar([0.02, 0.7], [0.02, 3.4], 0.14, plank);
    return;
  }
  box(-0.3, 0.04, 0.24, 0.72, 1.25, white, dark);
  const high = long * 0.95,
    [mast, end] = [0.14, -0.42],
    canvas = of(sailcloth, 42);
  spar([mast, 0.7], [mast, high], 0.17, plank);
  spar([mast, 1.75], [end, 1.65], 0.12, plank);
  spar([mast, high * 0.96], [0.49, 0.85], 0.04, dark);
  if (pick(43) < 0.6) return spar([mast - 0.02, 2], [end + 0.03, 1.9], 0.36, canvas); // furled on its boom
  // Both sides of the sail, as nothing is seen from behind.
  const sheet = [[mast - 0.012, 1.95], [end, 1.85], [end + 0.2, high * 0.72], [mast - 0.012, high * 0.9]].map(([s, m]) => { const [a, c] = at(s, 0); return [a, up(m), c]; });
  for (const side of [1, -1]) {
    const k = sheet.map((q) => batch.push(...q, -v * side, 0, u * side, canvas, 0, 0, -1))[0];
    for (const [a, b] of [[1, 2], [2, 3]]) batch.index.push(...(side > 0 ? [k, k + b, k + a] : [k, k + a, k + b]));
  }
}

const paints = [["#2f6d94", "#f1ecdf", "#c8472f"], ["#f1ecdf", "#2f6d94", "#e0aa3c"], ["#c8472f", "#f1ecdf", "#2f5f4a"], ["#3f8f8c", "#f1ecdf", "#c8472f"], ["#e0aa3c", "#2f5f7c", "#f1ecdf"]].map((list) => list.map(tone)),
  net = tone("#6f7c62"),
  crate = tone("#c79a5e");

/** A fishing boat by a warm sea: a hull of wood in two bright colours, pointed at both ends, and its sail furled on a slanting yard. */
export function addLateener(batch, x, y, z, [u, v], long, { unit, vertical }, pick) {
  const wide = Math.min(3.9, long * 0.3),
    [below, side, trim] = paints[Math.floor(pick(x, z, 41) * paints.length)],
    at = (s, t) => [x + (u * s * long - v * t * wide) / unit, z + (v * s * long + u * t * wide) / unit],
    up = (m) => y + m * vertical,
    hull = [[-0.5, 0], [-0.41, -0.26], [-0.2, -0.46], [0.08, -0.5], [0.33, -0.34], [0.5, 0], [0.33, 0.34], [0.08, 0.5], [-0.2, 0.46], [-0.41, 0.26]],
    trace = (share) => hull.map(([s, t]) => at(s * share, t * share)),
    box = (s0, s1, t, y0, y1, wall, lid = wall, middle = 0) => batch.add([at(s0, middle - t), at(s1, middle - t), at(s1, middle + t), at(s0, middle + t)], up(y0), up(y1), y1 - y0, wall, lid, -1),
    spar = (a, b, metres, color) => { const [p, q] = [at(a[0], 0), at(b[0], 0)]; addBar(batch, [p[0], up(a[1]), p[1]], [q[0], up(b[1]), q[1]], metres / unit, color); };
  batch.add(trace(0.96), up(-0.3), up(0.4), 0.7, below, below, -1);
  batch.add(trace(1), up(0.4), up(0.95), 0.55, side, plank, -1);
  hull.forEach((q, i) => {
    const [a, b] = [at(...q), at(...hull[(i + 1) % hull.length])];
    addBar(batch, [a[0], up(1.05), a[1]], [b[0], up(1.05), b[1]], 0.2 / unit, trim);
  });
  for (const s of [-0.5, 0.5]) spar([s, 0.5], [s * 1.02, 1.6], 0.16, trim); // the posts at both ends
  // A small house stands aft on the larger ones, and the others have thwarts.
  if (long > 10.5) {
    box(-0.33, -0.12, 0.23, 0.95, 2.3, white);
    box(-0.32, -0.11, 0.235, 1.75, 2.1, glass);
    box(-0.36, -0.09, 0.28, 2.3, 2.44, below);
  } else for (const s of [-0.24, -0.06]) box(s - 0.025, s + 0.025, 0.36, 0.95, 1.12, wood);
  // Nets and crates of fish before the mast.
  box(0.17, 0.27, 0.17, 0.95, 1.3, net);
  box(0.02, 0.08, 0.1, 0.95, 1.25, crate, crate, 0.24);
  box(0.02, 0.08, 0.1, 0.95, 1.25, crate, crate, -0.18);
  const high = long * 0.52;
  spar([0.12, 0.95], [0.12, high], 0.17, plank);
  spar([0.36, high * 0.52], [-0.3, high * 1.32], 0.12, plank);
  spar([0.33, high * 0.53], [-0.26, high * 1.25], 0.34, sailcloth[3]);
  spar([0.12, high], [0.49, 1.1], 0.04, dark);
}
