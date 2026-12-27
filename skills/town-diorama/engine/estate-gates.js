import * as T from "three";

// The gate of an apartment estate: a dark portal over the drive with a lit soffit, a booth
// under its long end, two barriers, and low walls with hedges that lead up to it. It
// belongs to no real estate and carries no name. Drawn with the pen of neighborhood.js, u
// across the drive and v into the estate, in metres.

/** Vertices of a chunk for its gates, beside those of everything else in it. */
export const GATE_CAP = { desktop: 6000, compact: 1300 };
const LIT = -3; // code of the `facade` attribute, see region.js
const LEG = 1.1, // metres that a leg of the portal is wide
  HEIGHT = 6.2; // metres of headroom
export const WING = { from: 1.2, length: 7, deep: 2.2 }; // metres beside the portal

const C = Object.fromEntries(
  Object.entries({
    bronze: "#4a4844",
    cap: "#6a665e",
    stone: "#c9c0ab",
    ledge: "#e4dcc8",
    hedge: "#4d7f46",
    glow: "#ffdc9a",
    glass: "#465a62",
    red: "#cf5744",
    white: "#fbf7e8",
    yellow: "#f0bd45",
  }).map(([k, hex]) => [k, new T.Color(hex)]),
);

/** Metres from the middle of a drive `w` wide to the middle of each leg. */
export const legOf = (w) => w / 2 + 2.6;

/**
 * Draw a gate over a drive `w` metres wide. `foot` is how deep it reaches into the ground,
 * `booth` the side of the guard, 1 or -1, or 0 without room for one, and `wings` tells
 * for the left and the right whether a wall fits there.
 */
export function drawGate(p, { w, foot, booth, wings }, compact) {
  const leg = legOf(w),
    reach = leg + LEG / 2,
    long = booth ? 4.4 : 0.6; // the roof reaches over the booth
  const from = -reach - (booth < 0 ? long : 0.6),
    to = reach + (booth > 0 ? long : 0.6);
  for (const u of [-leg, leg]) p.box(u, 0, LEG, 2.6, foot, HEIGHT, C.bronze);
  p.box((from + to) / 2, 0, to - from, 3.6, HEIGHT, HEIGHT + 0.75, C.bronze, C.cap);
  p.box((from + to) / 2, 0, to - from - 1.2, 0.7, HEIGHT - 0.12, HEIGHT, C.glow, C.glow, LIT);
  if (compact) return;

  // A pale frame before the dark one gives the front a second depth.
  p.box((from + to) / 2, -1.95, to - from + 0.3, 0.3, HEIGHT + 0.1, HEIGHT + 0.5, C.ledge);
  for (const u of [-leg, leg]) p.box(u - Math.sign(u) * (LEG / 2 + 0.05), 0, 0.1, 0.5, 0.4, HEIGHT - 0.4, C.glow, C.glow, LIT);
  if (booth) {
    const u = booth * (leg + 2.7);
    p.box(u, 0, 2.3, 3, foot, 0.95, C.stone);
    p.box(u, 0, 2.2, 2.9, 0.95, 2.6, C.glass, C.glass, LIT);
    p.box(u, 0, 2.7, 3.4, 2.6, 2.85, C.bronze, C.ledge);
  }
  // Traffic keeps right: the way out is closed, the way in stands half open.
  for (const side of [-1, 1]) {
    const hinge = side * (w / 2 + 0.7),
      tip = side * 0.35,
      rise = side < 0 ? 2.1 : 0;
    p.box(hinge, 1.9, 0.5, 0.5, foot, 1.15, C.yellow);
    for (let i = 0; i < 3; i++) {
      const at = (t) => [hinge + (tip - hinge) * t, 1.05 + rise * t, 1.9];
      p.bar(at(i / 3), at((i + 1) / 3), 0.14, i % 2 ? C.white : C.red);
    }
  }
  wings.forEach((free, k) => {
    if (!free) return;
    const side = k ? 1 : -1,
      out = Math.max(booth === side ? long + 0.4 : 0, WING.from);
    const u = side * (reach + out + WING.length / 2);
    p.box(u, -0.5, WING.length, 0.45, foot, 1.25, C.stone, C.ledge);
    p.box(u, 0.45, WING.length - 0.3, 1.1, foot, 0.95, C.hedge);
  });
}
