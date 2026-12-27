// A hotel by the sea or in the middle of a town: two storeys of glass around the lobby, above them rooms with
// a balcony each on both broad walls, narrow walls of stone with the windows of the corridor and the
// name high up, and a lounge of glass below a thin roof. known-detail.js hands over its tools as `kit`.

import { pane } from "./known-panes.js";

const SOLID = -1,
  LIT = -3;
const ROOM = 4, // metres of a room along the wall
  STOREY = 3.3,
  LOBBY = 6.2, // metres up to the band above the lobby
  BAND = 1.1,
  LOUNGE = 4.2, // metres of the storey below the roof
  DEEP = 1.3, // of a balcony
  AWAKE = 0.3; // of the rooms are lit at night
const plate = { board: "#f3f0e6", ink: "#3a3630", shine: [0.45, 0.05] };

export function createHotel({ C, unit, compact, noise, wayIn, girdle, planters, name, housed }) {
  /** The walls with rooms: the longest one, and those that run its way. The others are narrow. */
  function broad(t) {
    const long = t.sides.reduce((a, b) => (b.l > a.l ? b : a));
    return t.sides.filter((o) => Math.abs(o.ux * long.ux + o.uz * long.uz) > 0.7 && o.l * unit > 2 * ROOM);
  }
  /** What people below see of a balcony. */
  function under(t, side, s0, s1, y) {
    t.face([[s0, 0], [s1, 0], [s1, DEEP + 0.05], [s0, DEEP + 0.05]].map(([s, o]) => {
      const [x, z] = t.at(side, s, o);
      return [x, t.up(y), z];
    }), [0, -1, 0], C.concrete);
  }
  /** Where the rooms begin and end, in metres above the ground, and how many storeys of them there are. */
  function floorsOf(t) {
    const from = LOBBY + BAND + 0.2,
      to = t.tall - LOUNGE - 0.3,
      count = Math.floor((to - from) / (STOREY - 0.25));
    return { from, to, count, high: (to - from) / count };
  }

  function shape(t) {
    const { mark, wall, roof } = t.b.tones,
      pale = wall.clone().lerp(C.white, 0.6),
      { from, to, count, high } = floorsOf(t),
      dark = C.glass.clone().multiplyScalar(0.78),
      awake = C.glass.clone().lerp(C.warm, 0.3), // which shows by day as well
      rail = C.glass.clone().lerp(C.white, 0.5);
    // One that is too low for all this is a plain house with a lobby.
    if (count < 2) return girdle(t, t.tall - 0.8, t.tall + 0.06, 0.6, C.white, { top: roof });
    girdle(t, 0.2, LOBBY, 0.1, C.glass, t.glass());
    girdle(t, LOBBY, LOBBY + BAND, 0.8, C.white, { top: C.steel });
    girdle(t, to + 0.3, t.tall - 0.6, 0.25, C.glass, t.glass());
    girdle(t, to + 0.05, to + 0.3, 0.3, C.warm, { kind: LIT });
    girdle(t, t.tall - 0.6, t.tall + 0.06, 1.2, C.white, { top: roof });
    const rooms = broad(t);
    t.sides.forEach((side, n) => {
      const l = side.l * unit;
      for (let i = 0, piers = Math.max(1, Math.round(l / (compact ? 8 : 4))); i <= piers; i++) {
        const s = Math.min(l - 0.3, Math.max(0.3, (i / piers) * l));
        t.block(side, s - 0.3, s + 0.3, -0.1, 0.4, t.deep, LOBBY, pale);
      }
      if (l < 5) return;
      if (!rooms.includes(side)) {
        // The corridor ends at a strip of glass, beside a stripe in the colour of the house.
        const s = l / 2;
        t.block(side, s - 1, s + 1, 0, 0.12, from, to - 3.4, C.glass, t.glass());
        t.block(side, s + 1.15, s + 1.75, 0, 0.2, from, to - 3.4, mark);
        return;
      }
      // Stairs at one end have no windows. They break the row, on the other end of the opposite wall.
      const { bays, end, runs } = rowOf(t, side);
      t.block(side, end + 0.25, l - 0.02, -0.1, 0.5, from - 0.2, to, mark.clone().lerp(wall, 0.45));
      bays.forEach(([a, b], i) => {
        // A phone gets two rooms in one.
        if (compact && i % 2) return;
        if (compact) b = bays[i + 1]?.[1] ?? b;
        for (let k = 0; k < count; k++) {
          const y = from + k * high,
            lit = luckOf(t, n, i, k) < AWAKE;
          pane(t, side, a + 0.3, b - 0.3, y + 0.1, y + high - 0.55, 0.05, lit ? awake : dark, lit ? LIT : SOLID);
        }
      });
      // Balconies in rows, parted by the walls between the rooms.
      for (const [a, b] of runs) {
        for (const m of compact ? [a, b] : [...bays.map(([m]) => m), end]) if (m >= a - 0.01 && m <= b + 0.01) t.block(side, m - 0.12, m + 0.12, -0.05, DEEP + 0.05, from - 0.2, to, pale);
        for (let k = 0; k < count; k++) {
          const y = from + k * high;
          t.block(side, a, b, 0, DEEP, y - 0.2, y + (compact ? 0.9 : 0.08), pale);
          if (!compact) t.block(side, a, b, DEEP - 0.08, DEEP, y + 0.08, y + 1.05, rail, { top: C.white });
        }
      }
    });
  }
  /** The rooms along a wall as `bays` of [from, to], the `end` of the last one, and the `runs` of those with room for balconies. */
  function rowOf(t, side) {
    const end = side.l * unit - 3.4,
      count = Math.max(2, Math.round(end / ROOM)),
      bays = Array.from({ length: count }, (_, i) => [i, i + 1].map((k) => 0.3 + ((end - 0.3) * k) / count)),
      runs = [];
    for (const [a, b] of bays) {
      if (housed(...t.at(side, (a + b) / 2, DEEP + 0.4))) continue;
      if (runs.length && runs.at(-1)[1] > a - 0.01) runs.at(-1)[1] = b;
      else runs.push([a, b]);
    }
    return { bays, end, runs };
  }
  const luckOf = (t, n, i, k) => noise(i * 7.3 + n * 31 + t.seed * 97, k * 3.1 + 1);
  /** Curtains and frames of the rooms, and what people below see of the balconies. */
  function inside(t) {
    const { from, count, high } = floorsOf(t),
      pale = t.b.tones.wall.clone().lerp(C.white, 0.6),
      rooms = broad(t);
    t.sides.forEach((side, n) => {
      if (!rooms.includes(side)) return;
      const { bays, runs } = rowOf(t, side);
      for (let k = 0; k < count; k++) {
        const y = from + k * high;
        for (const [a, b] of runs) under(t, side, a - 0.12, b + 0.12, y - 0.2);
        if (!compact) bays.forEach(([a, b], i) => {
          const [low, top] = [y + 0.1, y + high - 0.55];
          pane(t, side, a + 0.3, a + 0.3 + (b - a - 0.6) * (0.18 + 0.5 * ((luckOf(t, n, i, k) * 13.7) % 1)), low, top, 0.08, pale);
          pane(t, side, (a + b) / 2 - 0.05, (a + b) / 2 + 0.05, low, top, 0.1, C.white);
        });
      }
    });
  }
  function near(t, front, shrubs) {
    wayIn(t, front, { half: 6, tall: 4.6, deep: 8, posts: 3 });
    planters(t, front, shrubs, 9);
    const { to, count } = floorsOf(t);
    if (count < 2) return;
    inside(t);
    name(t, front.side, front.s, Math.min(8, front.length - 2), LOBBY + BAND / 2, BAND - 0.05, 0.83, plate);
    const rooms = broad(t);
    for (const side of t.sides) {
      const l = side.l * unit;
      if (!rooms.includes(side) && l > 8) name(t, side, l / 2, Math.min(9, l - 2.5), to - 1.6, 2.1, 0.14, plate);
    }
  }
  return { shape, near };
}
