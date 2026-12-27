// The main building of a university: a ground floor of pale stone, brick above it with rows of square windows
// that have blinds, a bay in the middle that stands out and higher with one large window of many panes and the
// name, closed ends with the stairs, a round stair tower at the back, and ivy. No certain one: what is drawn here
// is what many of them share. known-detail.js hands over its tools as `kit`. Lengths are in metres.

import { pane } from "./known-panes.js";

const LIT = -3;
const STOREY = 3.8,
  BASE = 4.2, // of stone
  BAY = 3.6, // along the wall, for each window
  END = 4.2, // of the closed ends of a long wall
  PROUD = 2.2, // of the bay in the middle
  CROWN = 3.4, // that it is higher than the roof
  LINTEL = 0.75,
  SILL = 1.05,
  AWAKE = 0.16, // of the rooms are lit at night
  TOWER = 2.7; // half the width of the round stairs
/** Metres of the lowest building with this look, as the bay in the middle needs two storeys above the stone. */
export const LEAST = 9;
const plate = { board: "#ece7db", ink: "#3b3a36", shine: [0.4, 0.05] };

export function createCampus({ C, unit, compact, noise, wayIn, girdle, planters, flags, name, kept }) {
  const leaves = [0.72, 0.86, 1].map((k) => C.turf.clone().multiplyScalar(k));
  const halfOf = ({ length }) => Math.min(6.4, length * 0.2);
  /** The wall with the way in, or the longest one of a building that has none. */
  function faceOf(t) {
    if (t.b.front) return t.b.front;
    const side = t.sides.reduce((a, b) => (b.l > a.l ? b : a)),
      length = side.l * unit;
    return { side, length, s: length / 2, free: 0 };
  }
  /** The storeys above the stone, as [from, to]. */
  function floorsOf(t) {
    const high = t.tall - 0.5 - BASE,
      count = Math.max(1, Math.round(high / STOREY));
    return Array.from({ length: count }, (_, k) => [k, k + 1].map((i) => BASE + (high * i) / count));
  }
  /** The windows along a wall, each as its middle, and whether the wall is long enough for closed ends. */
  function baysOf(t, side, front) {
    const l = side.l * unit,
      long = l > 24,
      ends = long ? [END, l - END] : [1.2, l - 1.2],
      half = halfOf(front) + 0.4,
      parts = side === front.side ? [[ends[0], front.s - half], [front.s + half, ends[1]]] : long ? [ends] : [[ends[0], l / 2 - 1.7], [l / 2 + 1.7, ends[1]]];
    return { long, bays: parts.flatMap(([a, b]) => {
      const n = Math.floor((b - a) / BAY + 0.25);
      return Array.from({ length: Math.max(0, n) }, (_, i) => a + ((i + 0.5) * (b - a)) / n);
    }) };
  }
  /** Where the round stairs stand, at the back: the wall and the place along it, or nothing if something is in the way. */
  function towerOf(t, { side: { nx, nz } }) {
    const back = t.sides.filter((o) => o.nx * nx + o.nz * nz < -0.9 && o.l * unit > 24).sort((a, b) => b.l - a.l)[0];
    if (!back) return null;
    const l = back.l * unit;
    return [l - END - 1, END + 1].map((s) => ({ side: back, s })).find(({ s }) =>
      [[-TOWER - 1, 1], [TOWER + 1, 1], [0, TOWER + 2], [-TOWER, TOWER + 1], [TOWER, TOWER + 1]].every(([k, o]) => !kept(...t.at(back, s + k, o)))) ?? null;
  }

  function shape(t) {
    const front = faceOf(t),
      { wall, mark, roof } = t.b.tones,
      pale = C.pale,
      floors = floorsOf(t);
    girdle(t, t.deep, BASE - 0.35, 0.22, C.stone);
    girdle(t, BASE - 0.35, BASE, 0.42, pale);
    girdle(t, t.tall - 0.5, t.tall + 0.06, 0.4, pale, { top: roof });
    t.sides.forEach((side, n) => {
      const l = side.l * unit;
      if (l < 6) return;
      const { long, bays } = baysOf(t, side, front);
      bays.forEach((m, i) => {
        // On the ground floor the openings are taller, between piers of stone.
        pane(t, side, m - 1.15, m + 1.15, 0.9, BASE - 0.9, 0.26, C.glass, noise(m + n, t.seed) < AWAKE * 2 ? LIT : -1);
        // A phone gets one window for two.
        if (compact && i % 2 && bays[i - 1] > m - BAY * 1.5) return;
        const wide = compact && bays[i + 1] < m + BAY * 1.5 ? [m - 1, bays[i + 1] + 1] : [m - 1, m + 1];
        floors.forEach(([y0, y1], k) => {
          const [low, high] = [y0 + SILL, y1 - LINTEL];
          pane(t, side, wide[0] - 0.12, wide[1] + 0.12, low - 0.18, high + 0.2, 0.05, pale);
          pane(t, side, ...wide, low, high, 0.09, C.glass, noise(m * 1.7 + n * 31, k * 5.3 + t.seed) < AWAKE ? LIT : -1);
        });
      });
      if (long) {
        for (const [a, b] of [[0, END - 0.5], [l - END + 0.5, l]]) t.block(side, a, b, -0.3, 0.5, BASE, t.tall + 0.7, wall, { top: pale });
      } else {
        // The short walls have a strip of glass at the end of the corridor.
        t.block(side, l / 2 - 1.3, l / 2 + 1.3, -0.2, 0.3, BASE, t.tall - 1.2, pale);
        t.block(side, l / 2 - 1, l / 2 + 1, 0.2, 0.36, BASE + 0.4, t.tall - 1.6, C.glass, t.glass());
      }
    });
    // The bay in the middle.
    const { side, s } = front,
      half = halfOf(front),
      top = t.tall + CROWN;
    t.block(side, s - half, s + half, -5, PROUD, BASE, top, wall, { top: roof });
    t.block(side, s - half, s + half, -0.3, PROUD, t.deep, BASE, C.stone);
    t.block(side, s - half - 0.25, s + half + 0.25, -5.2, PROUD + 0.25, top, top + 0.5, pale, { top: roof });
    t.block(side, s - half - 0.2, s + half + 0.2, -0.2, PROUD + 0.2, BASE - 0.35, BASE, pale);
    const wide = Math.max(0.5, half - 1.7),
      [low, high] = [BASE + 1, t.tall - 1];
    if (high - low > 3) {
      pane(t, side, s - wide - 0.35, s + wide + 0.35, low - 0.35, high + 0.35, PROUD + 0.04, pale);
      const [columns, rows] = compact ? [2, 2] : [wide < 1.4 ? 1 : 4, Math.max(2, Math.round((high - low) / 1.9))];
      for (let i = 0; i < columns; i++) for (let k = 0; k < rows; k++) {
        const [a, b] = [i, i + 1].map((q) => s - wide + (2 * wide * q) / columns),
          [c, d] = [k, k + 1].map((q) => low + ((high - low) * q) / rows);
        pane(t, side, a + 0.07, b - 0.07, c + 0.05, d - 0.05, PROUD + 0.09, C.glass, noise(i + 3, k + t.seed * 7) < AWAKE * 2 ? LIT : -1);
      }
    }
    const tower = towerOf(t, front);
    if (tower) {
      const [x, z] = t.at(tower.side, tower.s, 0.7),
        n = compact ? 10 : 16;
      t.drum(x, z, TOWER, t.deep, t.tall + 2.4, pale, { n, top: roof });
      for (const [y0, y1] of floors) t.drum(x, z, TOWER + 0.06, y0 + 0.9, y1 - 0.5, C.glass, { n });
      t.drum(x, z, TOWER + 0.25, t.tall + 2.4, t.tall + 2.8, mark, { n });
    }
  }

  function near(t, front, shrubs) {
    const tower = towerOf(t, front);
    const { side, s, free, deep } = front,
      half = halfOf(front),
      { mark } = t.b.tones,
      base = wayIn(t, { side, s, free: free + PROUD }, { half: half - 1.4, tall: 3.3, deep: 0, wall: PROUD, lobby: false });
    // Columns carry a slab before the doors, above wide steps.
    if (free > PROUD + 3) {
      t.canopy(side, s - half, s + half, PROUD + 3.2, BASE - 0.35, base, { from: PROUD - 0.1, thick: 0.8, color: C.pale, posts: compact ? 2 : 4, inset: 0.6 });
      for (let i = 0; i < 3; i++) t.block(side, s - half - 0.05 - i * 0.4, s + half + 0.05 + i * 0.4, 0, PROUD + 3.4 + i * 0.45, -0.6, 0.5 - i * 0.16, C.step, { base });
    }
    name(t, side, s, 2 * half - 1.2, t.tall + CROWN / 2 + 0.3, 1.9, PROUD + 0.06, plate);
    flags(t, front, half + 3, 2);
    if (deep > 7) planters(t, front, shrubs, half + 2);
    t.sides.forEach((o, n) => {
      const l = o.l * unit;
      if (l < 6) return;
      const { long, bays } = baysOf(t, o, front);
      // Blinds, each drawn as far as somebody liked, and a bar in the middle of the window.
      if (!compact) bays.forEach((m) => floorsOf(t).forEach(([y0, y1], k) => {
        const [low, high] = [y0 + SILL, y1 - LINTEL],
          own = noise(m * 3.1 + n, k + t.seed * 11);
        if (own < 0.55) pane(t, o, m - 1, m + 1, high - (high - low) * (0.25 + own), high, 0.12, own < 0.3 ? C.paper : C.pale);
        pane(t, o, m - 0.05, m + 0.05, low, high, 0.14, C.white);
      }));
      if (o === front.side || compact) return;
      // Ivy climbs up from the corners of the walls without the way in.
      // On a short wall it ends before the first window, and none grows behind the round stairs.
      const ivy = long ? [[0.4, END - 0.8], [l - END + 0.8, l - 0.4]] : [[0.5, Math.min(l * 0.24, (bays[0] ?? l) - 1.35)]];
      ivy.forEach(([a, b], i) => {
        if (b - a < 0.8 || (tower?.side === o && Math.abs(tower.s - (a + b) / 2) < TOWER + 1)) return;
        const high = (0.5 + 0.45 * noise(n * 7 + i, t.seed)) * t.tall,
          out = long ? 0.54 : 0.17,
          count = Math.max(3, Math.round((b - a) / 0.55));
        // Its leaves hide the wall in strips that end higher or lower, the highest ones at the corner of the house.
        for (let k = 0; k < count; k++) {
          const [own, more] = [noise(k * 3.7 + i, n + t.seed), noise(n + i, k * 5.1 + t.seed)],
            [s0, s1] = [k, k + 1].map((q) => a + ((b - a) * q) / count),
            top = high * (1 - 0.75 * ((i ? count - 1 - k : k) / count) ** 1.6) * (0.84 + 0.16 * own);
          pane(t, o, s0, s1, 0, top, out + 0.02 * (k % 2), leaves[Math.floor(more * leaves.length)]);
          for (let y = 0.5 + more; y < top + 0.3; y += 2.5) {
            const [x, z] = t.at(o, (s0 + s1) / 2 + 0.3 * (own - 0.5), out - 0.15);
            shrubs.push([x, t.up(y), z, (0.42 + 0.2 * noise(y, k + n)) / unit, leaves[Math.floor(own * leaves.length)], (own + y) * 6.28, 0.8]);
          }
        }
      });
    });
    // Cloths with the news of the year hang beside the middle, without a word.
    if (compact || t.tall < 14) return;
    const { bays } = baysOf(t, side, front);
    for (const way of [-1, 1]) {
      // Between the first two windows, on the brick alone.
      const [m, next] = bays.filter((q) => (q - s) * way > 0).sort((p, q) => (p - q) * way);
      if (next === undefined || Math.abs(next - m) < 3.3) continue;
      pane(t, side, (m + next) / 2 - 0.45, (m + next) / 2 + 0.45, BASE + 1.2, t.tall - 2.2, 0.2, way < 0 ? mark : C.paper);
    }
  }
  return { shape, near };
}
