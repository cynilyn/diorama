import { Color } from "three";
import { towerHeight } from "./facades.js";

// What has gathered on the roofs of old blocks over the years: huts of tin sheets, awnings, water
// drums, aerials and pipes. Towers have a tank room, a mast with a warning light and rows of machines.
// planRoof() of roof-detail.js lends its tools, and everything keeps to the places that these find free.

const tone = (hex) => new Color(hex);
const C = {
  sheet: ["#b5503d", "#8f9896", "#4f84ad", "#a77a55", "#c7c4b8", "#5d8f7a", "#7a5143"].map(tone),
  wall: ["#d8cbb0", "#a9b5ae", "#c58d73", "#8da3b1", "#e3ddcc"].map(tone),
  drum: ["#3b78ad", "#2f3b42", "#c9cdca", "#3b78ad"].map(tone),
  steel: tone("#8c9695"), dark: tone("#3b474c"), door: tone("#5b7568"), pane: tone("#7fa3b0"),
  concrete: tone("#cfc8b8"), stain: tone("#a59c8b"), pipe: tone("#b9bdb8"), dish: tone("#eef0ea"), lamp: tone("#ff5a3c"), tarp: tone("#3f83c4"),
};
const LIT = -3;
const part = (n) => n - Math.floor(n);
const pick = (list, n) => list[Math.floor(part(n) * list.length)];

/**
 * Dresses one flat roof. `roof` has the tools and the chances of planRoof(): place, box, front, face, stairs, row,
 * washing and planting, the `seats` of what stands high already as [s0, s1, t0, t1], `lid`, the height in metres of the lift
 * room if there is one, `area` and `h` in square metres and metres, and `chance`, a number from 0 to 1.
 */
export function dressRoof({ area, h, lid, chance, seats, compact, place, box, front, face, stairs, row, washing, planting }) {
  const of = (k) => part(chance * 97.3 + k * 0.6180339);
  /** An upright drum on short legs. */
  function drum(s, t, r, y0, y1, color) {
    const ring = Array.from({ length: 8 }, (_, k) => [s + r * Math.cos(((k + 0.5) * Math.PI) / 4), t + r * Math.sin(((k + 0.5) * Math.PI) / 4)]);
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % 8];
      face([[...a, y0], [...b, y0], [...b, y1], [...a, y1]], [b[1] - a[1], a[0] - b[0], 0], color);
    });
    face(ring.map((q) => [...q, y1]), [0, 0, 1], color.clone().lerp(C.dish, 0.18));
  }
  /** A sheet that slopes along t, with its edge towards whoever looks from below. */
  function sheet(s0, s1, t0, t1, y0, y1, color) {
    face([[s0, t0, y0], [s1, t0, y0], [s1, t1, y1], [s0, t1, y1]], [0, 0, 1], color);
    const edge = color.clone().multiplyScalar(0.66), low = 0.1;
    front(s0, s1, t0, y0 - low, y0, -1, edge);
    front(s0, s1, t1, y1 - low, y1, 1, edge);
    for (const [s, way] of [[s0, -1], [s1, 1]]) face([[s, t0, y0 - low], [s, t1, y1 - low], [s, t1, y1], [s, t0, y0]], [way, 0, 0], edge);
  }
  /** A hut that somebody has put together: walls of any board there was, and two sheets that do not match. */
  function hut(k) {
    const n = of(k), a = 1.7 + 1.5 * of(k + 11), b = 1.3 + 0.9 * of(k + 23),
      spot = place(a + 0.25, b + 0.25, of(k + 31), of(k + 41));
    if (!spot) return false;
    const { s, t } = spot, tall = 2.05 + 0.35 * n, up = n < 0.5 ? 0.45 : -0.45,
      [l, r, f, d] = [s - a, s + a, t - b, t + b], split = s + (of(k + 7) - 0.5) * a;
    box(l, r, f, d, 0, tall, pick(C.wall, n * 5), C.stain);
    const [y0, y1] = [tall + 0.12 + Math.max(0, -up), tall + 0.12 + Math.max(0, up)];
    sheet(l - 0.25, split, f - 0.25, d + 0.25, y0, y1, pick(C.sheet, n * 7));
    sheet(split - 0.1, r + 0.25, f - 0.25, d + 0.25, y0 + 0.07, y1 + 0.07, pick(C.sheet, n * 7 + 0.31));
    for (const way of [-1, 1]) {
      const at = way < 0 ? f - 0.05 : d + 0.05;
      front(l + 0.3, l + 1.05, at, 0.05, 1.85, way, C.door);
      front(l + 1.35, r - 0.3, at, 0.95, 1.7, way, C.pane, n > 0.45 ? LIT : undefined);
    }
    if (n > 0.72) face([[split, f + 0.2, y0 + 0.2], [r, f + 0.2, y0 + 0.2], [r, d - 0.3, y1 + 0.2], [split, d - 0.3, y1 + 0.2]], [0, 0, 1], C.tarp);
    return true;
  }
  /** A sheet on four posts, to dry fish or to sit below. */
  function awning(k) {
    const a = 1.4 + of(k), b = 1.2, spot = place(a, b, of(k + 3), of(k + 5));
    if (!spot) return;
    const { s, t } = spot;
    for (const u of [s - a + 0.1, s + a - 0.1]) for (const v of [t - b + 0.1, t + b - 0.1]) box(u - 0.05, u + 0.05, v - 0.05, v + 0.05, 0, 2, C.steel, C.steel);
    sheet(s - a, s + a, t - b, t + b, 2, 2.35, pick(C.sheet, of(k + 9)));
  }
  /** A mast with the bars of an aerial, on a floor `y` metres up. */
  function aerial(s, t, y, k) {
    const tall = 2.6 + 1.6 * of(k);
    box(s - 0.045, s + 0.045, t - 0.045, t + 0.045, y, y + tall, C.steel, C.steel);
    box(s - 0.9, s + 0.9, t - 0.035, t + 0.035, y + tall - 0.35, y + tall - 0.27, C.steel, C.steel);
    for (let i = 0; i < 5; i++) {
      const u = s - 0.82 + i * 0.41, l = 0.55 - i * 0.06;
      box(u - 0.03, u + 0.03, t - l, t + l, y + tall - 0.27, y + tall - 0.21, C.steel, C.steel);
    }
  }
  function dish(s, t, y) {
    box(s - 0.05, s + 0.05, t - 0.05, t + 0.05, y, y + 0.6, C.dark, C.dark);
    const rim = Array.from({ length: 8 }, (_, k) => {
      const [u, v] = [0.62 * Math.cos((k * Math.PI) / 4), 0.62 * Math.sin((k * Math.PI) / 4)];
      return [s + u, t - 0.35 * v, y + 0.85 + 0.55 * v];
    });
    face(rim, [0, 0.8, 0.5], C.dish);
    face(rim.map(([u, v, w]) => [u, v - 0.03, w]), [0, -0.8, -0.5], C.steel);
  }
  /** The tank of the house, on the head of its stairs or on its lift room. */
  function tank([s0, s1, t0, t1], y) {
    const [s, t] = [(s0 + s1) / 2, (t0 + t1) / 2], a = Math.min(1.5, (s1 - s0) / 2 - 0.35), b = Math.min(1.1, (t1 - t0) / 2 - 0.3);
    if (a < 0.6 || b < 0.5) return;
    if (of(51) < 0.55) {
      box(s - a, s + a, t - b, t + b, y, y + 1.5, C.concrete, C.stain);
      front(s + a * 0.3, s + a * 0.3 + 0.12, t + b + 0.05, y - 1, y + 1.5, 1, C.steel);
    } else for (const u of a > 1.2 ? [-0.68, 0.68] : [0]) drum(s + u, t, 0.58, y, y + 1.35, pick(C.drum, of(52)));
  }

  /** A red and white mast with a warning light. */
  function mast(s, t, y) {
    box(s - 0.07, s + 0.07, t - 0.07, t + 0.07, y, y + 6, C.dish, C.dish);
    for (const up of [2, 4]) box(s - 0.09, s + 0.09, t - 0.09, t + 0.09, y + up, y + up + 0.9, C.lamp, C.lamp);
    for (const way of [-1, 1]) front(s - 0.16, s + 0.16, t + way * 0.16, y + 6, y + 6.35, way, C.lamp, LIT);
    face([[s - 0.16, t - 0.16, y + 6.35], [s + 0.16, t - 0.16, y + 6.35], [s + 0.16, t + 0.16, y + 6.35], [s - 0.16, t + 0.16, y + 6.35]], [0, 0, 1], C.lamp);
  }

  const tower = h >= towerHeight;
  if (!seats.length && area >= 60) stairs();
  const [seat] = seats, top = lid ?? 2.7;
  if (compact) {
    row(2, 0.8, 0.8, 1.2, C.pipe, { fan: true });
    return;
  }
  if (tower) {
    if (seat) {
      tank(seat, top + 0.28);
      mast(seat[0] + 0.5, seat[2] + 0.5, top);
    } else {
      // No room for a stair head: the tank and the mast stand on the roof itself.
      const base = place(1.9, 1.5, of(53), of(54)), foot = place(0.3, 0.3, of(55), of(56));
      if (base) {
        const { s, t } = base;
        box(s - 1.7, s + 1.7, t - 1.3, t + 1.3, 0, 1.2, C.concrete, C.stain);
        tank([s - 1.7, s + 1.7, t - 1.3, t + 1.3], 1.2);
      }
      if (foot) mast(foot.s, foot.t, 0);
    }
    row(3, 1.1, 1.1, 1.6, C.pipe, { fan: true });
    row(2, 0.9, 0.9, 1.3, C.concrete, { at: [of(1), of(2)] });
    return;
  }
  if (seat) {
    tank(seat, top + (lid ? 0.28 : 0.2));
    aerial(seat[0] + 0.35, seat[2] + 0.35, top + 0.1, 3);
    if (of(4) < 0.5) dish(seat[1] - 0.5, seat[3] - 0.45, top + 0.2);
  }
  // Some roofs are a village and others were cleared.
  const crowd = of(5), huts = crowd < 0.22 ? 0 : Math.min(5, Math.max(1, Math.round((area / 85) * crowd)));
  for (let k = 0; k < huts; k++) hut(60 + k * 3);
  row(1 + Math.floor(of(6) * 3), 0.7, 0.55, 1, C.dish, { fan: true });
  if (of(7) < 0.6) awning(8);
  const drums = place(1.5, 0.6, of(9), of(10));
  if (drums) for (let i = 0; i < 1 + Math.floor(of(12) * 3); i++) drum(drums.s - 0.95 + i * 0.95, drums.t, 0.42, 0, 1.05, pick(C.drum, of(13) + i * 0.27));
  if (of(14) < 0.65) washing(of(15), of(16));
  if (of(17) < 0.55) planting(1.6, 0.4);
  for (const k of [18, 21]) {
    const spot = place(0.2, 0.2, of(k), of(k + 1));
    if (spot) (of(k + 2) < 0.7 ? aerial : dish)(spot.s, spot.t, 0, k);
  }
  const pipes = place(Math.min(5, Math.sqrt(area) * 0.25), 0.22, 0.5, of(24));
  if (pipes) {
    const a = Math.min(5, Math.sqrt(area) * 0.25);
    for (const t of [-0.14, 0.1]) box(pipes.s - a, pipes.s + a, pipes.t + t, pipes.t + t + 0.1, 0.12, 0.24, C.pipe, C.pipe);
  }
}
