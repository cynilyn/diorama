import * as T from "three";
import { footprint } from "./building-types.js";
import { european } from "./theme.js";
import { wallPen } from "./wall-pen.js";

// The way into every building that has no shop front, stair shaft, open ground floor or gate of its
// own: a door towards the closest street, as wide as the house is large, with a step and a canopy.
// Windows on all sides and no door is what gives a building away as a painted block.

const LIT = -3; // code of the `facade` attribute, see region.js
/** By what a building is: half the width of the opening in metres, its height, how far the canopy and the step reach out, and how many leaves it has. */
export const DOORS = {
  house: { half: 0.55, high: 2.1, roof: 0.9, step: 1, leaves: 1 },
  works: { half: 0.55, high: 2.1, roof: 0.8, step: 0.7, leaves: 1 },
  flats: { half: 1.05, high: 2.4, roof: 1.3, step: 1.3, leaves: 2 },
  hall: { half: 2.6, high: 2.7, roof: 3, step: 3.4, leaves: 4 },
};
const EDGE = 0.4, // metres from an opening to the end of its wall
  FAR = 60, // from a street that is as good as none
  BEHIND = 25; // metres that a street on the other side of the house counts as farther
const tone = (hex) => new T.Color(hex);
const C = {
  frame: ["#3f464a", "#5b4a3d", "#6d7375"].map(tone), leaf: ["#6d4a35", "#2f4a5c", "#4d5b45", "#7a3f38", "#55595c"].map(tone),
  glass: tone("#a8b4b0"), stone: ["#c9c2b4", "#b3aea4", "#a5a29b"].map(tone), step: tone("#bfb9ac"), post: tone("#d9d4c8"), handle: tone("#d8d8d2"),
};
const noise = (x, z) => {
  const n = Math.sin(x * 83.1 + z * 197.9) * 31871.17;
  return n - Math.floor(n);
};

/** What kind of a door a building gets, or null for one that has its own. `sides` are those of sidesOf(). */
export function doorKind({ type, h, p, shop, known, stilts, brick }, sides, unit) {
  if (known?.hall) return "hall"; // the gym of a school
  if (shop || known || stilts || brick) return null; // a row of workers' houses has painted ones, one each
  if (type === 1 && sides.some(({ role, l }) => role === 1 && l * unit > 10)) return null; // a stair shaft, see dressHome()
  if (type === 3) return "works";
  const area = footprint(p, unit);
  if (european) return "house";
  return area > 450 ? "hall" : h < 7 && area < 170 ? "house" : "flats";
}

/**
 * Pure. Where the door of a house is, as { side, s }, or null without room for one. `sides` have
 * their `length` in metres and `at(s, out)`. `blocked(side, s0, s1, out)` tells whether something is in the way before a
 * wall, and `street(point)` where the closest one is: { x, z, metres }.
 */
export function planDoor({ x, z, sides }, kind, { blocked, street }) {
  const { half, roof } = DOORS[kind];
  let best = null;
  for (const [n, side] of sides.entries()) {
    const room = side.length / 2 - half - EDGE;
    if (room < 0) continue;
    // Large houses are entered in the middle, the others where chance has it, or beside that.
    const first = kind === "hall" ? 0 : kind === "works" ? -room : (noise(x + n, z) - 0.5) * 1.4 * room,
      s = [first, 0, room, -room, room / 2, -room / 2].map((o) => side.length / 2 + o).find((o) => !blocked(side, o - half - 0.2, o + half + 0.2, roof));
    if (s === undefined) continue;
    const [px, pz] = side.at(s, 1),
      way = street([px, pz]),
      before = way && (way.x - px) * side.nx + (way.z - pz) * side.nz > 0,
      far = way ? Math.min(FAR, way.metres) + (before ? 0 : BEHIND) : FAR;
    if (!best || far < best.far - 0.01) best = { side: n, s, far };
  }
  return best && { side: best.side, s: best.s };
}

/** Draws a door into a `batch` of region.js. `wall` is its side with `a` in map units, and `foot` the height of the ground before it. */
export function addDoor(batch, wall, s, kind, seed, { unit, vertical, compact }) {
  const { half, high, roof, step, leaves } = DOORS[kind],
    { box, quad } = wallPen(batch, wall, { unit, vertical }),
    out = [wall.nx, 0, wall.nz],
    pick = (list, k) => list[Math.floor(noise(seed, k) * list.length)],
    frame = pick(C.frame, 1),
    stone = pick(C.stone, 2),
    pane = (s0, s1, o, y0, y1, color, code) => quad([[s1, o, y0], [s0, o, y0], [s0, o, y1], [s1, o, y1]], out, color, code),
    sill = kind === "hall" ? 0.3 : 0.15,
    top = sill + high;
  // The step goes down into the ground, which may fall away beside the door.
  box(s - half - 0.3, s + half + 0.3, 0, step, -0.6, sill, C.step);
  if (kind === "hall") box(s - half - 0.7, s + half + 0.7, 0, step + 0.35, -0.6, sill / 2, C.step);
  // What surrounds it covers the windows of the wall behind.
  box(s - half - 0.22, s + half + 0.22, 0, 0.14, sill, top + 0.2, kind === "flats" || kind === "hall" ? stone : frame);
  pane(s - half, s + half, 0.155, sill, top, frame);
  const each = (2 * half) / leaves;
  for (let i = 0; i < leaves; i++) {
    const [s0, s1] = [s - half + i * each + 0.06, s - half + (i + 1) * each - 0.06];
    if (leaves === 1) pane(s0, s1, 0.17, sill + 0.03, top - 0.06, pick(C.leaf, 3));
    else pane(s0, s1, 0.17, sill + 0.1, top - 0.08, C.glass, LIT);
    if (compact) continue;
    const inner = leaves === 1 || i % 2 === 0 ? s1 - 0.12 : s0 + 0.12;
    pane(inner - 0.03, inner + 0.03, 0.19, sill + 0.85, sill + (leaves === 1 ? 1.05 : 1.45), C.handle);
  }
  if (european) {
    // Panels, a light above the door and a lintel of stone, and nothing that sticks out.
    if (!compact) for (const [y, h] of [[0.25, 0.7], [1.15, 0.62]]) for (const w of [-1, 1]) pane(s + w * 0.24 - 0.17, s + w * 0.24 + 0.17, 0.185, sill + y, sill + y + h, pick(C.leaf, 3).clone().multiplyScalar(0.72));
    box(s - half - 0.1, s + half + 0.1, 0, 0.17, top, top + 0.42, frame);
    pane(s - half + 0.05, s + half - 0.05, 0.185, top + 0.05, top + 0.36, C.glass, LIT);
    box(s - half - 0.34, s + half + 0.34, 0, 0.22, top + 0.42, top + 0.62, stone);
    return;
  }
  // The canopy, whose underside shows from the street.
  const [y0, y1] = [top + 0.25, top + (kind === "hall" ? 0.65 : 0.38)],
    wide = half + (kind === "hall" ? 0.9 : 0.35);
  box(s - wide, s + wide, 0, roof, y0, y1, kind === "house" ? frame : stone);
  quad([[s - wide, 0, y0], [s - wide, roof, y0], [s + wide, roof, y0], [s + wide, 0, y0]], [0, -1, 0], stone);
  if (kind === "hall") for (const e of [-1, 1]) box(s + e * (wide - 0.35) - 0.17, s + e * (wide - 0.35) + 0.17, roof - 0.45, roof - 0.11, 0, y0, C.post, C.post, { back: true });
  else if (!compact) pane(s - 0.12, s + 0.12, 0.2, y0 - 0.16, y0 - 0.04, C.glass, LIT);
}
