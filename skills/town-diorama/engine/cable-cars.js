// Draws cable cars: a station at each end, pylons between them, and two cabins that pass each other halfway. Where all of it
// is follows from the plan and the ground, see cable-line.js. Nothing here looks like a real one.

import * as T from "three";
import { addBar } from "./bars.js";
import { APART, CABIN, cabinAt, HALT, ROOM } from "./cable-line.js";
import { WIRE } from "./power-lines.js";

const STEP = 5, // metres between two points of a cable
  FOOT = 2.6; // metres across of that of a pylon
const tone = (hex) => new T.Color(hex);
const C = {
  steel: tone("#b9c1c1"), dark: tone("#59666b"), base: tone("#cfcabd"), wall: tone("#e9e4d8"), roof: tone("#4f6b66"), wood: tone("#9b7452"),
  glass: tone("#7fa3b0"), white: tone("#f2efe6"), cabins: ["#d98a3d", "#3f7f8c"].map(tone),
};
const PLAIN = -1,
  LIT = -3; // codes of buildingMaterial() in region.js

/** Boxes in metres along (s), across (t) and above (h) a place whose way is u, v. */
function boxPen(batch, { x, z, u, v, floor }, { unit, vertical }) {
  const at = (s, t, h) => [x + (u * s - v * t) / unit, floor + h * vertical, z + (v * s + u * t) / unit];
  /** The corners go around so that the face looks along n, told as [s, t, h]. */
  const face = (list, [s, t, h], color, code = PLAIN) => {
    const n = [u * s - v * t, h, v * s + u * t],
      k = list.map((q) => batch.push(...at(...q), ...n, color, 0, 0, code))[0];
    batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const box = (s0, s1, t0, t1, h0, h1, color, { code = PLAIN, lid = color } = {}) => {
    face([[s1, t1, h0], [s1, t0, h0], [s1, t0, h1], [s1, t1, h1]], [1, 0, 0], color, code);
    face([[s0, t0, h0], [s0, t1, h0], [s0, t1, h1], [s0, t0, h1]], [-1, 0, 0], color, code);
    face([[s0, t1, h0], [s1, t1, h0], [s1, t1, h1], [s0, t1, h1]], [0, 1, 0], color, code);
    face([[s1, t0, h0], [s0, t0, h0], [s0, t0, h1], [s1, t0, h1]], [0, -1, 0], color, code);
    face([[s0, t1, h1], [s1, t1, h1], [s1, t0, h1], [s0, t0, h1]], [0, 0, 1], lid);
    face([[s0, t0, h0], [s1, t0, h0], [s1, t1, h0], [s0, t1, h0]], [0, 0, -1], color);
  };
  /** A board across the way, `half` metres to each side, that rises from [s, h] to [s, h] and is `thick`. */
  const slab = ([sa, ha], [sb, hb], half, thick, color) => {
    const [[s0, h0], [s1, h1]] = sa < sb ? [[sa, ha], [sb, hb]] : [[sb, hb], [sa, ha]],
      rise = ((h1 - h0) * vertical * unit) / (s1 - s0),
      l = Math.hypot(1, rise);
    face([[s0, half, h0 + thick], [s1, half, h1 + thick], [s1, -half, h1 + thick], [s0, -half, h0 + thick]], [-rise / l, 0, 1 / l], color);
    face([[s0, -half, h0], [s1, -half, h1], [s1, half, h1], [s0, half, h0]], [rise / l, 0, -1 / l], color);
    face([[s0, half, h0], [s1, half, h1], [s1, half, h1 + thick], [s0, half, h0 + thick]], [0, 1, 0], color);
    face([[s1, -half, h1], [s0, -half, h0], [s0, -half, h0 + thick], [s1, -half, h1 + thick]], [0, -1, 0], color);
    face([[s1, half, h1], [s1, -half, h1], [s1, -half, h1 + thick], [s1, half, h1 + thick]], [1, 0, 0], color);
    face([[s0, -half, h0], [s0, half, h0], [s0, half, h0 + thick], [s0, -half, h0 + thick]], [-1, 0, 0], color);
  };
  return { at, box, slab };
}

/** Draws a station or a pylon into a `batch` of region.js. */
export function addStand(batch, stand, { ground, unit, vertical }) {
  const { at, box, slab } = boxPen(batch, stand, { unit, vertical }),
    { end, high, floor } = stand,
    span = (a, b) => [Math.min(a, b), Math.max(a, b)],
    bar = (a, b, metres, color) => addBar(batch, at(...a), at(...b), metres / unit, color),
    /** Metres from the floor down to the lowest corner of the ground, below 0. */
    lowest = (s, t) => Math.min(0, ...[-s, s].flatMap((a) => [-t, t].map((c) => {
      const [px, , pz] = at(a, c, 0);
      return (ground(px, pz) - floor) / vertical;
    })));
  if (!end) {
    box(-FOOT / 2, FOOT / 2, -FOOT / 2, FOOT / 2, lowest(FOOT / 2, FOOT / 2) - 0.5, 0.5, C.base);
    for (const s of [-1, 1]) for (const t of [-1, 1]) bar([s * 0.95, t * 0.95, 0.4], [s * 0.35, t * 0.35, high + 1.3], 0.34, C.steel);
    for (const h of [0.24, 0.46, 0.68, 0.88].map((n) => n * high)) {
      const r = 0.95 - (0.6 * h) / high;
      for (const [a, b] of [[[-r, -r], [r, -r]], [[r, -r], [r, r]], [[r, r], [-r, r]], [[-r, r], [-r, -r]]]) bar([...a, h], [...b, h], 0.18, C.steel);
    }
    // The arm with the wheels that carry the cables. It passes above the arm of a cabin, and the wheels hang on the inner
    // side of the cable, clear of an arm that comes around a bend.
    box(-0.4, 0.4, -APART - 0.2, APART + 0.2, high + 1.3, high + 1.8, C.dark);
    for (const t of [-1, 1]) {
      box(-0.6, 0.6, ...span(t * (APART - 0.8), t * (APART - 0.45)), high - 0.2, high + 0.25, C.dark);
      box(-0.25, 0.25, ...span(t * (APART - 0.8), t * (APART - 0.6)), high + 0.25, high + 1.3, C.dark);
    }
    return;
  }
  // The open side looks along the cable: away from a first station, back from the last.
  const way = -end,
    [back, front] = [(-way * ROOM.long) / 2, (way * ROOM.long) / 2],
    half = ROOM.wide / 2;
  box(...span(back, front), -half, half, lowest(ROOM.long / 2, half) - 1.5, 0, C.base);
  // A house for the machines and those who wait, then the open hall for the cabins.
  const wall = back + way * 5.4;
  box(...span(back + way * 0.4, wall), -half + 0.4, half - 0.4, 0, 6.4, C.wall);
  for (const side of [-1, 1]) {
    const t = side * (half - 0.4);
    for (const s of [1.5, 3.2]) box(...span(back + way * s, back + way * (s + 1.2)), ...span(t, t + side * 0.08), 1.6, 3.8, C.glass, { code: LIT });
    for (const [s, h] of [[7.2, 7.8], [12.4, 8.8]]) box(...span(back + way * s, back + way * (s + 0.4)), ...span(t, t - side * 0.4), 0, h, C.dark);
    box(...span(wall, front), ...span(side * (half - 0.5), side * (half - 0.6)), 0.95, 1.05, C.wood);
  }
  box(...span(wall, wall + way * 0.08), -2.6, 2.6, 0.2, 2.9, C.glass, { code: LIT });
  box(...span(back + way * 0.4, back + way * 0.32), -1.4, 1.4, 0, 2.6, C.glass, { code: LIT });
  // The roof rises towards the cable.
  const [low, top] = [6.4, 9.2],
    [s0, s1] = [back - way * 0.5, front + way * 0.9];
  bar([s0, 0, low + 0.1], [s1, 0, top + 0.1], 0.3, C.dark);
  slab([s0, low], [s1, top], half + 0.6, 0.3, C.roof);
}

/** The cabins and the cables of a town. `newBatch` makes an empty batch of region.js, whose mesh(material) draws it. */
export function createCableCars(lines, { unit, vertical, newBatch, material }) {
  const group = new T.Group(),
    cabins = [];
  group.name = "cable cars";
  for (const line of lines)
    for (const [k, side] of [-1, 1].entries()) {
      const batch = newBatch(),
        // Around the cable above it.
        { box } = boxPen(batch, { x: 0, z: 0, u: 1, v: 0, floor: 0 }, { unit, vertical }),
        [roof, floor] = [-CABIN.hang, -CABIN.hang - CABIN.tall],
        { long, wide } = CABIN;
      box(-1.9, 1.9, -1.25, 1.25, floor, floor + 1, C.cabins[k], { lid: C.dark });
      box(-1.82, 1.82, -1.17, 1.17, floor + 1, roof - 0.35, C.glass, { code: LIT });
      for (const s of [-1.9, -0.1, 1.7]) for (const t of [-1.25, 1.05]) box(s, s + 0.2, t, t + 0.2, floor + 1, roof - 0.35, C.white);
      box(-long, long, -wide, wide, roof - 0.35, roof, C.white);
      box(-0.1, 0.1, -0.1, 0.1, roof, 0.2, C.dark);
      box(-0.8, 0.8, -0.12, 0.12, 0, 0.35, C.dark);
      const mesh = batch.mesh(material);
      mesh.castShadow = false; // the shadows of the town stand still
      mesh.frustumCulled = false;
      group.add(mesh);
      cabins.push({ mesh, line, side, k });
    }
  const position = [];
  for (const { at, long, marks } of lines)
    for (const side of [-1, 1]) {
      const n = Math.ceil(long / STEP),
        points = [...new Set([...marks, ...Array.from({ length: n }, (_, i) => (long * i) / n)])].sort((a, b) => a - b);
      for (let i = 1; i < points.length; i++) position.push(...at(points[i - 1], side), ...at(points[i], side));
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  const cables = lines.length ? new T.LineSegments(g, new T.LineBasicMaterial({ color: WIRE.day, transparent: true, opacity: 0.6 })) : null;
  if (cables) cables.name = "cables";
  let last = null;
  return {
    group, cables,
    /** Brings the cabins to where they are at the second `elapsed`. */
    update(elapsed) {
      if (elapsed === last) return;
      last = elapsed;
      for (const { mesh, line, side, k } of cabins) {
        const s = HALT + (line.long - 2 * HALT) * cabinAt(elapsed, line.long)[k];
        mesh.position.set(...line.at(s, side));
        mesh.rotation.y = -line.way(s);
      }
    },
  };
}
