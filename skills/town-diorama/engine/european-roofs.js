// The steep roofs of an old European town, in place of the low ones of roof-detail.js: clay tiles in all
// tones of orange, gables of plaster or timber with small windows, dormers and chimneys of brick. Pure.
import { Color } from "three";
import { FINISH } from "./roof-finish.js";

const tone = (hex) => new Color(hex);
/** Mostly new and old clay, and slate now and then. */
export const tiles = ["#b8562f", "#c2643a", "#a94c2c", "#b3603c", "#9c4a31", "#c06f45", "#a65a3c", "#8a4530", "#7d5a48", "#4f565c"].map(tone);
const C = {
  brick: tone("#9a5140"), cap: tone("#6b4a40"), coping: tone("#d8cdb6"), pot: tone("#b8663f"), white: tone("#ece6d8"), glass: tone("#34444c"),
  beams: ["#3b2a22", "#6a3026", "#5c4431"].map(tone), board: tone("#6d5240"), mortar: tone("#d8c4a4"), zinc: tone("#6f7674"),
};
const LIT = -3; // code of the `facade` attribute, a window that shines at night
const EAVES = 0.42, // metres beyond the walls at the foot of the slopes
  VERGE = 0.16, // and beyond the gables, where the next house may begin
  STEEP = 0.92, // metres up for each metre in. The map draws heights 1.65 times as large
  HIGHEST = 6.4,
  MERCHANT = 10, // metres of wall, three storeys. Rows of homes are up to 9 m high, and cottages 6
  FOOT = 0.16; // how thick the edge is

export const roofTone = (n) => tiles[Math.floor(n * tiles.length)];

/**
 * The roof over a rectangle s0 … s1 by t0 … t1 as faces { points: [s, t, height][], out, color, finish?, code? }, or
 * null where it is too large. `wall` is the colour of the house, `timber` whether it has a frame, `color` that of the
 * tiles and `n(k)` a number from 0 to 1 for each k. `h` is the height of the walls in metres. `compact` leaves out
 * what is small.
 */
export function steepRoof({ s0, s1, t0, t1 }, { wall, timber, color, barn, n, compact, h = 0 }) {
  // The ridge runs along the longer side, so narrow houses turn their gable to the street.
  const turned = t1 - t0 > s1 - s0,
    at = (a, b, y) => (turned ? [b, a, y] : [a, b, y]),
    [a0, a1, b0, b1] = turned ? [t0, t1, s0, s1] : [s0, s1, t0, t1],
    [l, r, low, high] = [a0 - VERGE, a1 + VERGE, b0 - EAVES, b1 + EAVES],
    half = (high - low) / 2,
    mid = (low + high) / 2;
  if (half > 9 || r - l < 3) return null;
  const rise = Math.min(HIGHEST, half * STEEP * (0.92 + 0.2 * n(1))),
    slope = Math.hypot(half, rise),
    edge = color.clone().multiplyScalar(0.62),
    ridge = color.clone().lerp(C.mortar, 0.28),
    levelAt = (b) => FOOT + rise * (1 - Math.abs(b - mid) / half), // the height of the slope over b
    faces = [];
  const face = (points, out, color, more) => faces.push({ points: points.map((p) => at(...p)), out: at(...out), color, ...more });
  const tiled = (points, out, uv) => face(points, out, color, { finish: { mark: FINISH.tiles, uv } });
  // Some gables end in a small hip.
  // Others rise in steps above the tiles, but only those of the tall houses of merchants around the square.
  const stepped = !barn && !timber && h >= MERCHANT && half < 5.2 && n(9) < 0.3,
    hip = !barn && !stepped && n(2) < 0.22 ? 0.3 : 0,
    cut = hip * half * 0.8, // metres that the ridge draws back
    top = FOOT + rise * (1 - hip); // where the hip begins
  for (const [b, way] of [[low, -1], [high, 1]]) {
    const inner = mid + way * half * hip;
    const line = hip ? [[l, b, FOOT], [r, b, FOOT], [r, inner, top], [r - cut, mid, FOOT + rise], [l + cut, mid, FOOT + rise], [l, inner, top]] : [[l, b, FOOT], [r, b, FOOT], [r, mid, FOOT + rise], [l, mid, FOOT + rise]];
    tiled(line, [0, way * STEEP, 1], line.map(([a, , y]) => [a - l, slope * (1 - (y - FOOT) / rise)]));
    face([[l, b, 0], [r, b, 0], [r, b, FOOT], [l, b, FOOT]], [0, way, 0], edge);
  }
  face([[l, low, 0], [r, low, 0], [r, high, 0], [l, high, 0]], [0, 0, -1], edge); // seen from the street
  if (!compact) {
    // Round tiles in mortar on the ridge, and a gutter below both eaves of a house.
    const [from, to, y] = [l + cut + 0.05, r - cut - 0.05, FOOT + rise];
    for (const way of [-1, 1]) face([[from, mid + way * 0.24, y - 0.16], [to, mid + way * 0.24, y - 0.16], [to, mid, y + 0.13], [from, mid, y + 0.13]], [0, way * 0.5, 1], ridge);
    if (!barn) for (const [b, way] of [[low, -1], [high, 1]]) {
      face([[l + 0.1, b + way * 0.14, -0.06], [r - 0.1, b + way * 0.14, -0.06], [r - 0.1, b + way * 0.14, 0.1], [l + 0.1, b + way * 0.14, 0.1]], [0, way, 0], C.zinc);
      face([[l + 0.1, b, 0.1], [r - 0.1, b, 0.1], [r - 0.1, b + way * 0.14, 0.1], [l + 0.1, b + way * 0.14, 0.1]], [0, 0, 1], C.zinc);
    }
  }
  const beam = C.beams[Math.floor(n(3) * C.beams.length)];
  for (const [a, way, g] of [[a0, -1, l], [a1, 1, r]]) {
    const wide = half * hip,
      out = [way, 0, 0];
    if (hip) tiled([[g, mid - wide, top], [g, mid + wide, top], [g - way * cut, mid, FOOT + rise]], [way, 0, 0.6], [[0, slope * hip], [2 * wide, slope * hip], [wide, 0]]);
    // The gable, and the edge of the tiles before it.
    const crown = hip ? [[a, mid + wide, top], [a, mid - wide, top]] : [[a, mid, FOOT + rise]];
    face([[a, low, 0], [a, high, 0], [a, high, FOOT], ...crown, [a, low, FOOT]], out, barn ? C.board : wall);
    for (const side of [-1, 1]) {
      const end = mid + side * wide,
        foot = side < 0 ? low : high;
      face([[g, foot, FOOT], [g, end, top], [g, end, top - 0.34], [g, foot, FOOT - 0.2]], out, edge);
      // Its back, as one looks up below it.
      face([[g, foot, FOOT - 0.02], [g, end, top - 0.02], [a, end, top - 0.02], [a, foot, FOOT - 0.02]], [0, side * -1, -1], edge);
    }
    if (stepped) {
      const count = Math.max(3, Math.round(half / 0.95)),
        [front, back] = [a + way * (VERGE + 0.04), a - way * 0.22];
      let foot = 0;
      for (let i = 0; i < count; i++) {
        const w = ((b1 - b0) / 2) * (1 - i / count) + (i ? 0.12 : 0),
          y = FOOT + (rise * (i + 1)) / count + 0.3,
          rect = (x, from, to, wide) => [[x, mid - wide, from], [x, mid + wide, from], [x, mid + wide, to], [x, mid - wide, to]];
        face(rect(front, foot, y, w), out, wall);
        face(rect(back, foot, y, w), [-way, 0, 0], wall);
        for (const s of [-1, 1]) face([[front, mid + s * w, foot], [back, mid + s * w, foot], [back, mid + s * w, y], [front, mid + s * w, y]], [0, s, 0], wall);
        face([[front, mid - w, y], [front, mid + w, y], [back, mid + w, y], [back, mid - w, y]], [0, 0, 1], C.coping);
        if (!compact) face(rect(front + way * 0.05, y - 0.14, y, w + 0.05), out, C.coping);
        foot = y;
      }
    }
    if (compact || barn) continue;
    const lift = stepped ? VERGE + 0.06 : 0;
    const plate = (b, y, w, h, over, color, code, off = over + lift) => face([[a + way * off, b - w / 2, y], [a + way * off, b + w / 2, y], [a + way * off, b + w / 2, y + h], [a + way * off, b - w / 2, y + h]], out, color, code ? { code } : {});
    if (timber) {
      // A beam at every floor, posts on it, and braces that lean to the middle.
      const floors = Math.max(1, Math.round(top / 1.9));
      const within = (y) => half * (1 - (y - FOOT) / rise) - 0.45;
      for (let i = 0; i < floors; i++) {
        const y = 0.05 + i * 1.9,
          h = 0.2,
          half1 = within(y + h);
        if (half1 < 0.5) break;
        plate(mid, y, 2 * half1, h, 0.03, beam);
        for (let k = -3; k <= 3; k++) {
          const b = mid + k * 1.05,
            up = Math.min(1.9, (1 - (Math.abs(k * 1.05) + 0.4) / half) * rise + FOOT - y);
          if (up > 0.7) plate(b, y, 0.17, up, 0.035, beam);
          if (up > 1.6 && k && Math.abs(k) === 2) {
            const s = Math.sign(k);
            face([[a + way * 0.04, b, y + 0.2], [a + way * 0.04, b + s * 0.19, y + 0.2], [a + way * 0.04, b - s * 0.75, y + 1.9], [a + way * 0.04, b - s * 0.94, y + 1.9]], out, beam);
          }
        }
      }
    }
    // Windows of the lofts: two below, one above them.
    const pane = (b, y, w, h, k) => {
      plate(b, y - 0.08, w + 0.24, h + 0.16, 0.06, C.white);
      for (const s of [-1, 1]) plate(b + (s * w) / 4, y, w / 2 - 0.05, h, 0.09, C.glass, n(k + way) < 0.4 ? LIT : undefined);
    };
    if (half > 2.6) {
      if (half > 3.4) for (const s of [-1, 1]) pane(mid + s * 1.05, 0.75, 0.72, 0.85, 20 + s);
      else pane(mid, 0.75, 0.75, 0.85, 20);
      if (rise > 3.9) pane(mid, 2.75, 0.6, 0.65, 25);
    }
  }
  if (barn) return faces;
  // Dormers stand on the slopes in even steps.
  const long = r - l - 2 * cut,
    count = compact || long < 6.4 || n(4) < 0.3 ? 0 : Math.max(1, Math.floor(long / 3.7));
  for (const way of count ? [-1, 1] : []) {
    for (let i = 0; i < count; i++) {
      const a = l + cut + (long * (i + 0.5)) / count,
        w = 0.62,
        b = mid + way * half * 0.68,
        y0 = levelAt(b),
        y1 = y0 + 1.05,
        y2 = y1 + 0.62;
      if (y2 > FOOT + rise - 0.15) break;
      const back = (y) => mid + way * half * (1 - (y - FOOT) / rise); // where the slope is as high as y
      face([[a - w, b, y0], [a + w, b, y0], [a + w, b, y1], [a, b, y2], [a - w, b, y1]], [0, way, 0], timber ? wall : C.white);
      for (const s of [-1, 1]) {
        face([[a + s * w, b, y0], [a + s * w, b, y1], [a + s * w, back(y1), y1]], [s, 0, 0], edge);
        const o = w + 0.16,
          drop = 0.16;
        tiled([[a + s * o, b + way * 0.14, y1 - drop], [a, b + way * 0.14, y2], [a, back(y2), y2], [a + s * o, back(y1 - drop), y1 - drop]], [s, 0, 1], [[0, 0.9], [0, 0], [2, 0], [2, 0.9]]);
        const x = a + (s * 0.42) / 2;
        face([[x - 0.18, b + way * 0.03, y0 + 0.14], [x + 0.18, b + way * 0.03, y0 + 0.14], [x + 0.18, b + way * 0.03, y1 - 0.04], [x - 0.18, b + way * 0.03, y1 - 0.04]], [0, way, 0], C.glass, n(30 + i + way) < 0.35 ? { code: LIT } : {});
      }
    }
  }
  // Chimneys rise beside the ridge.
  const stacks = n(5) < 0.35 && r - l > 8 ? 2 : 1;
  for (let i = 0; i < stacks; i++) {
    const a = l + (r - l) * (stacks > 1 ? 0.25 + 0.5 * i : 0.3 + 0.4 * n(6)),
      b = mid + (n(7 + i) < 0.5 ? -1 : 1) * 0.75,
      y0 = levelAt(b) - 0.7,
      y1 = FOOT + rise + 0.75,
      box = (hw, hd, from, to, color) => {
        for (const s of [-1, 1]) {
          face([[a - hw, b + s * hd, from], [a + hw, b + s * hd, from], [a + hw, b + s * hd, to], [a - hw, b + s * hd, to]], [0, s, 0], color);
          face([[a + s * hw, b - hd, from], [a + s * hw, b + hd, from], [a + s * hw, b + hd, to], [a + s * hw, b - hd, to]], [s, 0, 0], color);
        }
        face([[a - hw, b - hd, to], [a + hw, b - hd, to], [a + hw, b + hd, to], [a - hw, b + hd, to]], [0, 0, 1], color);
      };
    box(0.42, 0.3, y0, y1, C.brick);
    if (compact) continue;
    box(0.5, 0.38, y1, y1 + 0.12, C.cap);
    box(0.13, 0.13, y1 + 0.12, y1 + 0.42, C.pot);
  }
  return faces;
}
