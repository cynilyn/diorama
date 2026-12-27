// The way for ambulances at a hospital: a lane over the pavement up to a door of its own beside the main
// one, with a roof, a red board and an ambulance that waits. known-detail.js draws it with the close-ups.
// Lengths are in metres along the front (`s`) and before it (`o`).

import { within } from "./known-places.js";

/** What its board says. All words are on one sheet, which region.js draws beforehand. */
export const EMERGENCY = "응급실";

const HALF = 2.7, // of the lane
  ASIDE = 13.4, // from the middle of the front, clear of the roof of the main door
  LEAST = 11, // before the wall, for the ambulance and its roof
  ROOF = 5,
  CAR = { from: 5.7, long: 5.6 };
/** Letters on red, which shine at night. */
const board = { board: "#b63a30", ink: "#fbf7ee", shine: [0.5, 0.9] };

export function createHospital({ C, unit, compact, name, levelOf, pave, buildings }) {
  /** Where cars get to its door before a `court`, or null: { s, half, deep }. */
  function driveOf(building, { side, s: middle, length, free, street }) {
    if (!street || free < LEAST || free > 40 || length < 2 * (ASIDE + HALF + 1)) return null;
    const near = buildings.filter(({ box: b }) => b !== building.box && b[0] < building.box[1] + 45 / unit && b[1] > building.box[0] - 45 / unit && b[2] < building.box[3] + 45 / unit && b[3] > building.box[2] - 45 / unit),
      open = (s) => {
        if (s < HALF + 1 || s > length - HALF - 1) return false;
        for (let o = 1; o <= free; o += 2)
          for (const k of [-HALF - 1, 0, HALF + 1]) {
            const [x, z] = [side.a.x + ((s + k) * side.ux + o * side.nx) / unit, side.a.y + ((s + k) * side.uz + o * side.nz) / unit];
            if (near.some(({ p }) => within(p, x, z))) return false;
          }
        return true;
      },
      s = [middle + ASIDE, middle - ASIDE].find(open);
    return s === undefined ? null : { s, half: HALF, deep: free };
  }
  /**
   * What tells from afar that people lie here: closed ends with the stairs on the long walls, and a stripe in the
   * colour of the house up the short ones, but not on the one `facing` the street, which has the door, the name and the cross.
   */
  function wards(t, facing) {
    const longest = Math.max(...t.sides.map(({ l }) => l * unit)),
      { wall, mark } = t.b.tones;
    if (t.tall < 14) return;
    for (const side of t.sides) {
      const l = side.l * unit;
      if (l < 9) continue;
      if (l > longest * 0.8 && l > 24) {
        for (const [a, b] of [[0, 3.6], [l - 3.6, l]]) t.block(side, a, b, -0.2, 0.35, t.deep, t.tall + 0.5, wall, { top: C.pale });
      } else if (side !== facing) {
        const half = Math.min(2.4, l * 0.14);
        t.block(side, l / 2 - half, l / 2 + half, -0.2, 0.4, t.deep, t.tall + 0.9, mark, { top: C.pale });
        t.block(side, l / 2 - 0.7, l / 2 + 0.7, 0.3, 0.46, 1, t.tall - 1.6, C.glass, t.glass());
      }
    }
  }
  /** The lane, the door with its roof, and the ambulance. */
  function emergency(t, side, { s, half, deep }) {
    const base = levelOf(t, side, s, half),
      strip = (from, to, o0, o1, color, lift) => pave(t, side, [from, to], [o0, o1], () => color, { size: 4, lift });
    strip(s - half, s + half, 0, deep, C.roofway, 0.0027);
    for (const m of [s - half, s + half - 0.18]) strip(m, m + 0.18, ROOF, deep, C.line, 0.0032);
    t.block(side, s - 2.6, s + 2.6, -0.3, 0.4, -0.4, 3.2, C.glass, t.glass({ base, top: C.pale }));
    t.block(side, s - 1.3, s + 1.3, 0.4, 0.5, 0, 2.6, C.warm, { base, kind: -3 });
    t.canopy(side, s - 3.6, s + 3.6, ROOF, 3.7, base, { posts: 2, inset: 0.35 });
    t.block(side, s - 3.6, s + 3.6, ROOF, ROOF + 0.14, 3.6, 4.9, C.alarm, { base });
    name(t, side, s, 6, 4.25 + (base - t.crest) / t.metre, 1.1, ROOF + 0.16, board, EMERGENCY);
    ambulance(t, side, s, CAR.from);
  }
  /** A white van with a red band and no word on it, that looks at the street. */
  function ambulance(t, side, s, o) {
    // On a slope the wheel that stands highest tells how high it is.
    const base = Math.max(...[-1, 1].flatMap((k) => [0, 1].map((end) => t.ground(...t.at(side, s + k, o + end * CAR.long))))),
      put = (a, b, c, d, e, f, color, look) => t.block(side, s + a, s + b, o + c, o + d, e * 0.8, f * 0.8, color, { base, ...look }); // as flat as cars are
    for (const way of [-1, 1]) for (const c of [0.8, 4]) put(way * 0.92 - 0.12, way * 0.92 + 0.12, c, c + 0.75, 0.05, 0.8, C.tyre);
    put(-0.98, 0.98, 0, 4.3, 0.4, 2.5, C.white);
    put(-0.96, 0.96, 4.3, CAR.long, 0.4, 1.35, C.white);
    put(-0.9, 0.9, 4.3, 4.95, 1.35, 2.1, C.dark, { top: C.white });
    put(-1, 1, -0.02, 4.32, 1.05, 1.3, C.alarm, { top: C.white });
    put(-0.8, 0.8, 3.7, 4.05, 2.5, 2.75, C.alarm, { kind: -3 });
    if (compact) return;
    for (const [c, d] of [[0.5, 1.9], [2.2, 3.9]]) put(-1.01, 1.01, c, d, 1.6, 2.2, C.dark, { top: C.white });
    put(-0.7, 0.7, -0.04, 0.1, 1.6, 2.2, C.dark, { top: C.white });
    put(-0.8, 0.8, CAR.long - 0.02, CAR.long + 0.05, 0.75, 0.95, C.warm);
  }
  return { driveOf, emergency, wards };
}
