// The houses of a village in the high mountains: a low broad roof far out over all walls, a gable of boards that looks at
// the lane, and a balcony with flowers across it. european-walls.js paints their walls. Pure.
import { PETAL } from "./petals.js";
import { Color } from "three";
import { FINISH } from "./roof-finish.js";

const tone = (hex) => new Color(hex);
const shingles = ["#6d5a4a", "#5c5651", "#75604c", "#4f4b49", "#84604a"].map(tone),
  flowers = ["#c8362e", "#d9507a", "#d8452f"].map(tone),
  C = { slab: tone("#5a3f2a"), rail: tone("#6f4c30"), stone: tone("#a39d90"), cap: tone("#6c675f"), white: tone("#efe8d8"), glass: tone("#34444c"), leaf: tone("#4d7434") };
const LIT = -3, // code of the `facade` attribute, a window that shines at night
  OVER = { eaves: 1.35, verge: 1.7 }, // metres that the roof reaches beyond the walls
  STEEP = 0.38, // metres up for each metre in
  THICK = 0.3,
  BALCONY = { deep: 1.15, rail: 0.95 };

export const chaletTone = (n) => shingles[Math.floor(n * shingles.length)];

/** The roof and the balconies of a chalet as steepRoof() of european-roofs.js has its faces, or null where it is too large. `wall` is the colour of its boards. */
export function chaletRoof({ s0, s1, t0, t1 }, { wall, color, n, compact, h = 0 }) {
  const turned = t1 - t0 > s1 - s0,
    at = (a, b, y) => (turned ? [b, a, y] : [a, b, y]),
    [a0, a1, b0, b1] = turned ? [t0, t1, s0, s1] : [s0, s1, t0, t1],
    inner = (b1 - b0) / 2,
    mid = (b0 + b1) / 2;
  if (inner > 9 || a1 - a0 < 4) return null;
  const [l, r, half] = [a0 - OVER.verge, a1 + OVER.verge, inner + OVER.eaves],
    rise = inner * STEEP * (0.92 + 0.16 * n(1)),
    levelAt = (b) => THICK + rise * (1 - Math.abs(b - mid) / inner), // it goes on down beyond the walls
    [top, foot] = [levelAt(mid), levelAt(mid + half)],
    slope = Math.hypot(half, top - foot),
    edge = wall.clone().multiplyScalar(0.62),
    faces = [];
  const face = (points, out, color, more) => faces.push({ points: points.map((p) => at(...p)), out: at(...out), color, ...more });
  const box = (x0, x1, y0, y1, h0, h1, color, lid = color, more) => {
    for (const [y, way] of [[y0, -1], [y1, 1]]) face([[x0, y, h0], [x1, y, h0], [x1, y, h1], [x0, y, h1]], [0, way, 0], color, more);
    for (const [x, way] of [[x0, -1], [x1, 1]]) face([[x, y0, h0], [x, y1, h0], [x, y1, h1], [x, y0, h1]], [way, 0, 0], color, more);
    face([[x0, y0, h1], [x1, y0, h1], [x1, y1, h1], [x0, y1, h1]], [0, 0, 1], lid, more);
  };
  for (const way of [-1, 1]) {
    const b = mid + way * half;
    face([[l, b, foot], [r, b, foot], [r, mid, top], [l, mid, top]], [0, way * STEEP, 1], color, { finish: { mark: FINISH.tiles, uv: [[0, slope], [r - l, slope], [r - l, 0], [0, 0]] } });
    face([[l, b, foot - THICK], [r, b, foot - THICK], [r, b, foot], [l, b, foot]], [0, way, 0], edge);
    // One looks up at its boards from the lane.
    face([[l, b, foot - THICK], [r, b, foot - THICK], [r, mid, top - THICK], [l, mid, top - THICK]], [0, -way * STEEP, -1], edge);
    for (const [a, out] of [[l, -1], [r, 1]]) face([[a, b, foot - THICK], [a, mid, top - THICK], [a, mid, top + 0.05], [a, b, foot + 0.05]], [out, 0, 0], edge);
  }
  // Where the balconies hang, and the windows of the loft above them.
  const floor = -h / 2 + 0.1,
    bloom = flowers[Math.floor(n(3) * flowers.length)];
  for (const [a, way] of [[a0, -1], [a1, 1]]) {
    face([[a, b0, 0], [a, b1, 0], [a, mid, top - THICK]], [way, 0, 0], wall);
    if (compact) continue;
    const plate = (b, y, w, tall, off, color, code) => face([[a + way * off, b - w / 2, y], [a + way * off, b + w / 2, y], [a + way * off, b + w / 2, y + tall], [a + way * off, b - w / 2, y + tall]], [way, 0, 0], color, code ? { code } : {});
    if (rise > 1.5) {
      plate(mid, 0.12, 1.15, 0.95, 0.04, C.white);
      for (const s of [-1, 1]) plate(mid + s * 0.25, 0.2, 0.42, 0.78, 0.07, C.glass, n(20 + way + s) < 0.45 ? LIT : undefined);
    }
    // The one at the back is missing now and then.
    if (h < 5 || (way < 0 ? n(5) : n(6)) < 0.25) continue;
    const [x0, x1] = way < 0 ? [a - BALCONY.deep, a] : [a, a + BALCONY.deep],
      [y1, y2] = [b0 + 0.25, b1 - 0.25],
      front = a + way * BALCONY.deep;
    box(x0, x1, y1, y2, floor, floor + 0.14, C.slab);
    face([[x0, y1, floor], [x1, y1, floor], [x1, y2, floor], [x0, y2, floor]], [0, 0, -1], C.slab);
    // Boards with a gap below them, the hand rail, and boxes of flowers on it.
    const rim = [Math.min(front, front - way * 0.08), Math.max(front, front - way * 0.08)],
      count = Math.max(3, Math.round((y2 - y1) / 0.62)),
      wide = (y2 - y1) / count;
    for (let i = 0; i < count; i++) box(...rim, y1 + i * wide + 0.05, y1 + (i + 1) * wide - 0.05, floor + 0.26, floor + BALCONY.rail - 0.08, C.rail);
    box(rim[0] - 0.03, rim[1] + 0.03, y1, y2, floor + BALCONY.rail - 0.08, floor + BALCONY.rail, C.slab);
    for (const y of [y1, y2 - 0.08]) box(x0, x1, y, y + 0.08, floor + 0.14, floor + BALCONY.rail, C.rail);
    const boxes = Math.max(2, Math.round((y2 - y1) / 2.4)),
      [f0, f1] = way < 0 ? [front - 0.26, front] : [front, front + 0.26];
    for (let i = 0; i < boxes; i++) {
      const y = y1 + ((i + 0.5) * (y2 - y1)) / boxes;
      box(f0, f1, y - 0.8, y + 0.8, floor + BALCONY.rail - 0.22, floor + BALCONY.rail - 0.02, C.leaf);
      box(f0, f1, y - 0.72, y + 0.72, floor + BALCONY.rail - 0.02, floor + BALCONY.rail + 0.17, bloom, bloom, { code: PETAL });
    }
  }
  if (!compact) box(l + 0.05, r - 0.05, mid - 0.16, mid + 0.16, top - 0.05, top + 0.12, edge);
  // A chimney of stone beside the ridge, and stones that hold the shingles down in a storm.
  const [a, b] = [l + (r - l) * (0.35 + 0.3 * n(7)), mid + (n(8) < 0.5 ? -1 : 1) * 1.1];
  box(a - 0.45, a + 0.45, b - 0.4, b + 0.4, levelAt(b) - 0.4, top + 0.7, C.stone);
  if (compact) return faces;
  box(a - 0.6, a + 0.6, b - 0.55, b + 0.55, top + 0.7, top + 0.84, C.cap);
  if (n(9) < 0.5) for (const way of [-1, 1]) for (let i = 0; i < 5; i++) {
    const [p, q] = [l + ((r - l) * (i + 0.5 + 0.3 * (n(30 + i) - 0.5))) / 5, mid + way * half * 0.62];
    if (Math.abs(p - a) < 0.9 && Math.abs(q - b) < 1) continue;
    box(p - 0.2, p + 0.2, q - 0.17, q + 0.17, levelAt(q) - 0.1, levelAt(q) + 0.2, C.stone);
  }
  return faces;
}
