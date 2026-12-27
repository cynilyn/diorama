import * as T from "three";
import { FAMILY, familyOf } from "./building-types.js";
import { wallPen } from "./wall-pen.js";

// What hangs on the walls of a Korean town besides signs: the outdoor units of air conditioners
// with their pipes, rain pipes at the corners, and the yellow pipe that brings the gas. Mostly on
// walls away from the street. It joins the mesh of the chunk.

/** Most vertices of a chunk. Phones go without. */
export const GEAR_CAP = 9000;
const tone = (hex) => new T.Color(hex);
const C = {
  unit: ["#e4e4de", "#d8d9d4", "#cfcdc4"].map(tone),
  grille: tone("#6d7375"), bracket: tone("#8d9192"), hose: tone("#dcd8cc"),
  rain: ["#8b9091", "#b9b6ac", "#6f6a62"].map(tone), gas: tone("#cfae52"), meter: tone("#c9ccc8"),
};
const noise = (x, z) => {
  const n = Math.sin(x * 91.7 + z * 247.3) * 24634.6345;
  return n - Math.floor(n);
};

/**
 * Whether no sign of planSigns hangs on a wall within `half` metres of `s`, between the heights y0 and y1. `signs` are those of
 * this wall, and `lift` how much higher the wall counts its heights from than they do.
 */
export const clearOfSigns = (signs, s, half, y0, y1, lift = 0) =>
  signs.every((o) => Math.abs(o.s - s) >= half + (o.upright ? 0.2 : o.wide / 2) || y0 + lift >= o.y + o.tall / 2 + 0.05 || y1 + lift <= o.y - o.tall / 2 - 0.05);

/** Widths and heights in metres of the bays of these walls, as in familyGrid: windows between piers with room for a unit. */
const bays = { [FAMILY.villa]: () => [3.9, 2.9], [FAMILY.brick]: (look) => [look < 1.5 ? 3.2 : 4.1, 3.2], [FAMILY.stone]: (look) => [look < 0.5 ? 2.5 : look < 1.5 ? 3.6 : 4.4, 3.5] };

/**
 * Pure. What hangs on one house in metres along its walls: { side, kind, s, y0, y1 }, where kind is
 * "unit", "rain" or "gas". `house` has x, z, `style`, `metres` from its lowest floor to the roof,
 * `front`, the height of its shop fronts or 0, `floors` above these, and `sides` as { length, street,
 * free(s, half, out, y0, y1) }.
 */
export function planGear(house) {
  const { x, z, style, metres, front, floors, sides } = house,
    size = bays[familyOf(style)]?.((style >> 3) & 3),
    gear = [];
  if (!size || metres > 26) return gear;
  const storey = (metres - front) / floors,
    owned = noise(x, z) * 0.8; // some houses have many, others none
  let gas = false;
  sides.forEach((side, n) => {
    const { length, street, free } = side;
    if (length < 3) return;
    const count = Math.max(1, Math.floor(length / size[0] + 0.5)),
      cell = length / count;
    // Between the windows, their feet a little above the floor.
    for (let floor = 0; floor < floors; floor++)
      for (let k = 1; k < count; k++) {
        const chance = noise(x * 3 + n * 7 + k, z * 5 + floor);
        if (chance > (street ? 0.35 : 1) * owned) continue;
        const y0 = front + floor * storey + (floor || front ? 0.35 : 0.5);
        if (free(k * cell, 0.5, 0.8, y0, y0 + 0.72)) gear.push({ side: n, kind: "unit", s: k * cell, y0, y1: y0 + 0.72 });
      }
    // Pipes run past every floor, so they give way to a sign on any of them.
    if (!street && !gas && noise(z, x + n) < 0.6 && length > 4 && free(0.7, 0.2, 0.4, 0, metres)) {
      gas = true;
      gear.push({ side: n, kind: "gas", s: 0.7, y0: 0, y1: front + (floors - 1) * storey + 1.4 });
    }
    if (noise(z + n, x * 2) < (street ? 0.25 : 0.6) && free(length - 0.25, 0.15, 0.3, 0, metres)) gear.push({ side: n, kind: "rain", s: length - 0.25, y0: 0.1, y1: metres });
  });
  return gear;
}

/** Draws them into a `batch` of region.js. `walls` are the sides with `a` in map units, ux, uz, nx, nz and `foot`, the height of their lowest floor. */
export function addGear(batch, house, gear, { unit, vertical }) {
  const start = batch.position.length,
    own = noise(house.z, house.x);
  for (const { side, kind, s, y0, y1 } of gear) {
    const { nx, nz } = house.sides[side],
      { box, quad } = wallPen(batch, house.sides[side], { unit, vertical });
    if (kind === "unit") {
      const body = C.unit[Math.floor(noise(s, y0 + own) * C.unit.length)];
      box(s - 0.42, s + 0.42, 0.12, 0.5, y0, y1, body);
      // The fan is a dark square to one side, as round as anybody can tell from the street.
      quad([[s + 0.32, 0.52, y0 + 0.1], [s - 0.16, 0.52, y0 + 0.1], [s - 0.16, 0.52, y1 - 0.1], [s + 0.32, 0.52, y1 - 0.1]], [nx, 0, nz], C.grille);
      box(s - 0.46, s + 0.46, 0, 0.46, y0 - 0.08, y0, C.bracket);
      box(s - 0.5, s - 0.42, 0, 0.08, y0 + 0.2, y1 + 0.75, C.hose);
    } else if (kind === "gas") {
      box(s - 0.05, s + 0.05, 0.03, 0.13, y0, y1, C.gas);
      box(s - 0.2, s + 0.2, 0.02, 0.26, 1.1, 1.6, C.meter);
    } else box(s - 0.07, s + 0.07, 0.02, 0.18, y0, y1, C.rain[Math.floor(own * C.rain.length)]);
  }
  return (batch.position.length - start) / 3;
}
