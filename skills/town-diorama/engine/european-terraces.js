// The terraces that a mill town built for its workers: one long low roof of slate over a row of like houses, with a chimney
// on every wall between two of them. european-walls.js paints their brick, windows and doors, a house of two bays each. Pure.
import { Color } from "three";
import { FINISH } from "./roof-finish.js";

const tone = (hex) => new Color(hex),
  slates = ["#4a5056", "#555a5e", "#5c5854", "#474d54"].map(tone),
  C = { stack: tone("#87432f"), cap: tone("#d0c4aa"), pot: tone("#b8663f") };
const EAVES = 0.3, // metres beyond the walls
  VERGE = 0.1,
  STEEP = 0.62,
  FOOT = 0.14,
  HOUSE = 5.603; // metres from one chimney to the next, two bays of the wall in european-walls.js

export const terraceTone = (n) => slates[Math.floor(n * slates.length)];

/** The faces of the roof over such a row, as steepRoof() of european-roofs.js has them. */
export function terraceRoof({ s0, s1, t0, t1 }, { wall, color, compact }) {
  const turned = t1 - t0 > s1 - s0,
    at = (a, b, y) => (turned ? [b, a, y] : [a, b, y]),
    [a0, a1, b0, b1] = turned ? [t0, t1, s0, s1] : [s0, s1, t0, t1],
    [l, r, low, high] = [a0 - VERGE, a1 + VERGE, b0 - EAVES, b1 + EAVES],
    [mid, half] = [(low + high) / 2, (high - low) / 2],
    rise = half * STEEP,
    top = FOOT + rise,
    slope = Math.hypot(half, rise),
    edge = color.clone().multiplyScalar(0.62),
    faces = [];
  const face = (points, out, tint, more) => faces.push({ points: points.map((p) => at(...p)), out: at(...out), color: tint, ...more });
  for (const [b, way] of [[low, -1], [high, 1]]) {
    face([[l, b, FOOT], [r, b, FOOT], [r, mid, top], [l, mid, top]], [0, way * STEEP, 1], color, { finish: { mark: FINISH.tiles, uv: [[0, slope], [r - l, slope], [r - l, 0], [0, 0]] } });
    face([[l, b, 0], [r, b, 0], [r, b, FOOT], [l, b, FOOT]], [0, way, 0], edge);
  }
  face([[l, low, 0], [r, low, 0], [r, high, 0], [l, high, 0]], [0, 0, -1], edge);
  for (const [a, way] of [[l, -1], [r, 1]]) face([[a, low, 0], [a, high, 0], [a, high, FOOT], [a, mid, top], [a, low, FOOT]], [way, 0, 0], wall);
  const count = Math.max(1, Math.round((a1 - a0) / HOUSE));
  for (let i = 0; i <= count; i++) {
    // Those at both ends stand within the gables.
    const a = Math.min(a1 - 0.4, Math.max(a0 + 0.4, a0 + ((a1 - a0) * i) / count));
    const box = (hw, hd, from, to, tint, b = mid) => {
      for (const s of [-1, 1]) {
        face([[a - hw, b + s * hd, from], [a + hw, b + s * hd, from], [a + hw, b + s * hd, to], [a - hw, b + s * hd, to]], [0, s, 0], tint);
        face([[a + s * hw, b - hd, from], [a + s * hw, b + hd, from], [a + s * hw, b + hd, to], [a + s * hw, b - hd, to]], [s, 0, 0], tint);
      }
      face([[a - hw, b - hd, to], [a + hw, b - hd, to], [a + hw, b + hd, to], [a - hw, b + hd, to]], [0, 0, 1], tint);
    };
    box(0.34, 0.62, top - 0.6, top + 0.75, C.stack);
    if (compact) continue;
    box(0.41, 0.69, top + 0.75, top + 0.87, C.cap);
    for (const s of [-0.34, 0.34]) box(0.11, 0.11, top + 0.87, top + 1.2, C.pot, mid + s);
  }
  return faces;
}
