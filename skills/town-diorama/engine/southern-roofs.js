// The roofs of a town of the European south, in place of the steep ones of european-roofs.js: hollow tiles on a gentle slope,
// with the eaves at the street where houses stand wall to wall, hipped where one stands alone, and here and there a flat one
// with a pergola on which people sit. No house is a real one. Pure.
import { Color } from "three";
import { FINISH } from "./roof-finish.js";

const tone = (hex) => new Color(hex);
const tiles = ["#c67b50", "#bb6c44", "#cd8b60", "#b57450", "#c99166", "#a9633f"].map(tone),
  C = { floor: tone("#c08a66"), coping: tone("#efe4cc"), wood: tone("#8a6a4c"), cap: tone("#a9633f"), leaf: tone("#5d7f3d"), pot: tone("#b5643e"), sooty: tone("#5b4a40") };
const EAVES = 0.5, // metres beyond the walls at the foot of the slopes
  VERGE = 0.08, // and beyond the gables, where the next house begins
  SLOPE = 0.36, // metres up for each metre in
  FOOT = 0.18,
  FLAT = 0.13; // of the houses have a terrace
export const roofTone = (n) => tiles[Math.floor(n * tiles.length)];

/** The faces of the roof as steepRoof() of european-roofs.js has them, or null where it is too large. */
export function southernRoof({ s0, s1, t0, t1 }, { wall, color, barn, n, compact }) {
  const [wide, deep] = [s1 - s0, t1 - t0],
    [short, long] = [Math.min(wide, deep), Math.max(wide, deep)];
  if (short < 3 || short > 18) return null;
  const faces = [];
  if (!barn && long < 15 && n(9) < FLAT) {
    const put = (points, out, color, more) => faces.push({ points, out, color, ...more });
    const box = (x0, x1, y0, y1, h0, h1, color, lid = color) => {
      for (const [y, way] of [[y0, -1], [y1, 1]]) put([[x0, y, h0], [x1, y, h0], [x1, y, h1], [x0, y, h1]], [0, way, 0], color);
      for (const [x, way] of [[x0, -1], [x1, 1]]) put([[x, y0, h0], [x, y1, h0], [x, y1, h1], [x, y0, h1]], [way, 0, 0], color);
      put([[x0, y0, h1], [x1, y0, h1], [x1, y1, h1], [x0, y1, h1]], [0, 0, 1], lid);
    };
    put([[s0, t0, 0.06], [s1, t0, 0.06], [s1, t1, 0.06], [s0, t1, 0.06]], [0, 0, 1], C.floor);
    const W = 0.24;
    box(s0, s1, t0, t0 + W, 0, 0.75, wall, C.coping);
    box(s0, s1, t1 - W, t1, 0, 0.75, wall, C.coping);
    box(s0, s0 + W, t0 + W, t1 - W, 0, 0.75, wall, C.coping);
    box(s1 - W, s1, t0 + W, t1 - W, 0, 0.75, wall, C.coping);
    if (compact) return faces;
    // A pergola over one half, with vines on its laths, and pots along the wall.
    const [x0, x1] = n(10) < 0.5 ? [s0 + 0.6, (s0 + s1) / 2] : [(s0 + s1) / 2, s1 - 0.6],
      [y0, y1] = [t0 + 0.8, t1 - 0.8],
      top = 1.5;
    for (const x of [x0, x1]) for (const y of [y0, y1]) box(x - 0.07, x + 0.07, y - 0.07, y + 0.07, 0.06, top, C.wood);
    for (const y of [y0, y1]) box(x0 - 0.2, x1 + 0.2, y - 0.08, y + 0.08, top, top + 0.12, C.wood);
    const count = Math.max(3, Math.floor((y1 - y0) / 0.8));
    for (let i = 0; i <= count; i++) {
      const y = y0 + ((y1 - y0) * i) / count;
      box(x0 - 0.3, x1 + 0.3, y - 0.05, y + 0.05, top + 0.12, top + 0.2, C.wood);
      if (n(20 + i) < 0.6) box(x0 + 0.3 * n(40 + i), x1 - 0.3 * n(50 + i), y - 0.34, y + 0.3, top + 0.2, top + 0.36, C.leaf);
    }
    const free = n(10) < 0.5 ? [(s0 + s1) / 2 + 0.6, s1 - 0.6] : [s0 + 0.6, (s0 + s1) / 2 - 0.6];
    for (let i = 0; i < 3; i++) {
      const x = free[0] + ((free[1] - free[0]) * i) / 2;
      box(x - 0.2, x + 0.2, t1 - W - 0.6, t1 - W - 0.2, 0.06, 0.32, C.pot);
      box(x - 0.28, x + 0.28, t1 - W - 0.68, t1 - W - 0.12, 0.32, 0.66, C.leaf);
    }
    return faces;
  }
  // A narrow and deep house of a row has its ridge along the street, across the depth. All others have it along their length.
  const row = long / short > 1.18 && long < 14,
    turned = (deep > wide) !== row,
    at = (a, b, y) => (turned ? [b, a, y] : [a, b, y]),
    [a0, a1, b0, b1] = turned ? [t0, t1, s0, s1] : [s0, s1, t0, t1],
    side = row ? VERGE : EAVES,
    [l, r, low, high] = [a0 - side, a1 + side, b0 - EAVES, b1 + EAVES],
    [half, mid] = [(high - low) / 2, (low + high) / 2],
    rise = Math.min(3.2, half * SLOPE * (0.9 + 0.25 * n(1))),
    hip = row ? 0 : Math.min(half, (r - l) * 0.46),
    slope = Math.hypot(half, rise),
    top = FOOT + rise,
    edge = color.clone().multiplyScalar(0.66),
    ridge = color.clone().lerp(C.coping, 0.25);
  const face = (points, out, color, more) => faces.push({ points: points.map((p) => at(...p)), out: at(...out), color, ...more });
  const tiled = (points, out, uv) => face(points, out, color, { finish: { mark: FINISH.tiles, uv } });
  for (const [b, way] of [[low, -1], [high, 1]]) {
    tiled([[l, b, FOOT], [r, b, FOOT], [r - hip, mid, top], [l + hip, mid, top]], [0, way * SLOPE, 1], [[0, slope], [r - l, slope], [r - l - hip, 0], [hip, 0]]);
    face([[l, b, 0], [r, b, 0], [r, b, FOOT], [l, b, FOOT]], [0, way, 0], edge);
  }
  face([[l, low, 0], [r, low, 0], [r, high, 0], [l, high, 0]], [0, 0, -1], C.coping); // seen from the street
  for (const [a, way, g, wallAt] of [[l, -1, l + hip, a0], [r, 1, r - hip, a1]]) {
    if (hip) {
      tiled([[a, low, FOOT], [a, high, FOOT], [g, mid, top]], [way * SLOPE, 0, 1], [[0, Math.hypot(hip, rise)], [2 * half, Math.hypot(hip, rise)], [half, 0]]);
      face([[a, low, 0], [a, high, 0], [a, high, FOOT], [a, low, FOOT]], [way, 0, 0], edge);
    } else {
      face([[wallAt, low, 0], [wallAt, high, 0], [wallAt, high, FOOT], [wallAt, mid, top], [wallAt, low, FOOT]], [way, 0, 0], wall);
      for (const b of [low, high]) face([[a, b, FOOT], [a, mid, top], [a, mid, top - 0.24], [a, b, FOOT - 0.18]], [way, 0, 0], edge);
    }
  }
  if (compact || barn) return faces;
  for (const way of [-1, 1]) face([[l + hip, mid + way * 0.22, top - 0.09], [r - hip, mid + way * 0.22, top - 0.09], [r - hip, mid, top + 0.1], [l + hip, mid, top + 0.1]], [0, way * 0.5, 1], ridge);
  // A plastered chimney with a small roof of two tiles.
  const x = l + hip + (r - l - 2 * hip) * (0.25 + 0.5 * n(6)),
    y = mid + (n(7) < 0.5 ? -1 : 1) * Math.min(1.4, half * 0.35),
    [w, d, h0, h1] = [0.42, 0.3, FOOT + rise * (1 - Math.abs(y - mid) / half) - 0.4, top + 0.6];
  for (const s of [-1, 1]) {
    face([[x - w, y + s * d, h0], [x + w, y + s * d, h0], [x + w, y + s * d, h1], [x - w, y + s * d, h1]], [0, s, 0], C.coping);
    face([[x + s * w, y - d, h0], [x + s * w, y + d, h0], [x + s * w, y + d, h1], [x + s * w, y - d, h1]], [s, 0, 0], C.coping);
    face([[x - w - 0.1, y + s * (d + 0.12), h1], [x + w + 0.1, y + s * (d + 0.12), h1], [x + w + 0.1, y, h1 + 0.3], [x - w - 0.1, y, h1 + 0.3]], [0, s * 0.6, 1], C.cap);
    face([[x + s * (w + 0.1), y - d - 0.12, h1], [x + s * (w + 0.1), y + d + 0.12, h1], [x + s * (w + 0.1), y, h1 + 0.3]], [s, 0, 0], C.sooty);
  }
  return faces;
}
