// A school as every town in Korea has one: a long block of four or five storeys with a ribbon of windows
// to each classroom and a band of colour below it, a bay in the middle that stands higher and carries the
// clock and the name, stairs at both ends, and before it the platform from which the head speaks to the
// yard. Its further buildings are gyms below a low vault. known-detail.js hands over its tools as `kit`.

import { pane } from "./known-panes.js";

const SOLID = -1,
  LIT = -3;
const ROOM = 8.2, // metres of a classroom along the wall
  STOREY = 3.7,
  SILL = 1.05, // metres from the floor to the glass
  LINTEL = 0.65, // and from the glass to the next floor
  STAIRS = 3.8, // metres of the stairs at each end
  PROUD = 1.4, // metres that the bay in the middle stands out
  CROWN = 2.8, // and that it is higher than the roof
  AWAKE = 0.1, // of the rooms are lit at night
  PLATFORM = [4.2, 3.4, 0.95]; // half the width, the depth and the height of the platform
/** Metres of the forecourt to both sides of its middle, and how deep it is at most. */
export const SCHOOL_COURT = [17, 15];
const plate = { board: "#f3f0e6", ink: "#2c4256", shine: [0.3, 0.05] };

export function createSchool({ C, unit, vertical, ground, compact, noise, wayIn, levelOf, girdle, planters, flags, name, vaults }) {
  const same = (o, { a }) => o.a.x === a.x && o.a.y === a.y;
  /** The wall with the way in: its `side`, the middle `s` along it and its `length`. */
  function faceOf(t) {
    if (t.b.front) return t.b.front;
    const side = t.sides.reduce((a, b) => (b.l > a.l ? b : a)),
      length = side.l * unit;
    return { side, length, s: length / 2, free: 0 };
  }
  const bayOf = ({ length }) => Math.min(5.2, length * 0.15);
  /** A disc on a wall, for the clock. */
  function disc(t, side, s, y, r, out, color, kind = SOLID) {
    // Heights are drawn larger than widths, and a clock must be round.
    const flat = vertical * unit,
      n = compact ? 10 : 18;
    t.face(Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI,
        [x, z] = t.at(side, s + r * Math.cos(a), out);
      return [x, t.up(y + (r * Math.sin(a)) / flat), z];
    }), [side.nx, 0, side.nz], color, kind);
  }
  /** Metres along a wall that classrooms take, as [from, to], without the stairs and the bay in the middle. */
  function roomsOf(t, side, front) {
    const l = side.l * unit;
    if (l < 2 * STAIRS + ROOM * 0.7) return [];
    const ends = [STAIRS + 0.3, l - STAIRS - 0.3],
      half = bayOf(front) + 0.3,
      parts = same(side, front.side) ? [[ends[0], front.s - half], [front.s + half, ends[1]]] : [ends];
    return parts.flatMap(([a, b]) => {
      const n = Math.round((b - a) / ROOM);
      return b - a < 3 ? [] : Array.from({ length: Math.max(1, n) }, (_, i) => [0, 1].map((k) => a + ((b - a) * (i + k)) / Math.max(1, n)));
    });
  }
  const floorsOf = (t) => {
    const count = Math.max(1, Math.round(t.tall / STOREY));
    return Array.from({ length: count }, (_, i) => [i, i + 1].map((k) => (k / count) * t.tall));
  };

  function shape(t) {
    if (t.b.known.hall) return hall(t);
    const front = faceOf(t),
      { mark, wall } = t.b.tones,
      pale = wall.clone().lerp(C.white, 0.55),
      soft = mark.clone().lerp(wall, 0.35),
      floors = floorsOf(t);
    // The floors show on the walls as thin ledges, which cast a line of shade.
    for (const [y] of floors.slice(1)) girdle(t, y - 0.12, y + 0.14, 0.16, pale);
    girdle(t, t.tall - 0.35, t.tall + 0.06, 0.22, C.white, { top: t.b.tones.roof });
    for (const side of t.sides) {
      const l = side.l * unit,
        main = same(side, front.side);
      for (const [a, b] of roomsOf(t, side, front))
        for (const [k, [y0, y1]] of floors.entries()) {
          const [low, high] = [y0 + SILL, y1 - LINTEL],
            [from, to] = [a + 0.45, b - 0.45];
          if (main) pane(t, side, from, to, y0 + 0.3, low - 0.12, 0.05, soft);
          pane(t, side, from - 0.1, to + 0.1, low - 0.12, high + 0.1, 0.07, C.white);
          const awake = noise(a + k * 7.3, t.seed) < AWAKE,
            count = compact ? 1 : 2;
          for (let i = 0; i < count; i++)
            pane(t, side, from + ((to - from) * i) / count + (i ? 0.12 : 0), from + ((to - from) * (i + 1)) / count - (i < count - 1 ? 0.12 : 0), low, high, 0.11, C.glass, awake ? LIT : SOLID);
        }
      // Stairs at both ends of the long walls, a little proud and with one tall window.
      if (l > 26)
        for (const [a, b] of [[0, STAIRS], [l - STAIRS, l]]) {
          t.block(side, a, b, -0.4, 0.42, t.deep, t.tall + 0.5, main ? soft : pale);
          if (t.tall > 7) pane(t, side, a + 1.25, b - 1.25, STOREY + 0.6, t.tall - 1.1, 0.47, C.glass);
        }
      // The end of the corridor on the short walls.
      else for (const [y0, y1] of floors) {
        pane(t, side, l / 2 - 1, l / 2 + 1, y0 + SILL - 0.1, y1 - LINTEL + 0.1, 0.05, C.white);
        pane(t, side, l / 2 - 0.88, l / 2 + 0.88, y0 + SILL, y1 - LINTEL, 0.09, C.glass);
      }
    }
    // The bay in the middle, with the glass of the stairs, the name and the clock.
    const { side, s } = front,
      half = bayOf(front),
      top = t.tall + CROWN;
    t.block(side, s - half, s + half, -3, PROUD, t.deep, top, mark, { top: pale });
    t.block(side, s - half - 0.2, s + half + 0.2, -3.2, PROUD + 0.2, top, top + 0.3, C.white);
    for (const m of [s - half, s + half - 0.5]) t.block(side, m, m + 0.5, PROUD - 0.1, PROUD + 0.22, 0, top, pale);
    if (t.tall > 9) {
      const wide = half - 1.5;
      pane(t, side, s - wide - 0.14, s + wide + 0.14, 4.5, t.tall - 2.1, PROUD + 0.04, C.white);
      const bars = compact ? 1 : 3;
      for (const [y0, y1] of floors) {
        const [low, high] = [Math.max(4.65, y0 + 0.12), Math.min(t.tall - 2.25, y1 - 0.02)];
        if (high - low < 0.6) continue;
        for (let i = 0; i < bars; i++) pane(t, side, s - wide + (2 * wide * i) / bars + 0.06, s - wide + (2 * wide * (i + 1)) / bars - 0.06, low, high, PROUD + 0.08, C.glass);
      }
    }
    const y = t.tall + CROWN / 2 + 0.1;
    disc(t, side, s, y, 1.62, PROUD + 0.06, C.dark);
    disc(t, side, s, y, 1.42, PROUD + 0.1, C.white, LIT);
    // Ten past ten, as on every clock in a picture.
    const flat = vertical * unit;
    for (const [turn, long, thick] of [[-0.96, 0.75, 0.12], [1.05, 1.12, 0.08]]) {
      const [c, d] = [Math.cos(turn), Math.sin(turn)],
        q = (u, v) => {
          const [x, z] = t.at(side, s + d * u + c * v, PROUD + 0.14);
          return [x, t.up(y + (c * u - d * v) / flat), z];
        };
      t.face([q(-0.15, -thick), q(-0.15, thick), q(long, thick * 0.5), q(long, -thick * 0.5)], [side.nx, 0, side.nz], C.dark);
    }
  }

  /** The gym: closed walls with windows high up, piers, a band of colour and a low vault. */
  function hall(t) {
    const { mark, wall } = t.b.tones,
      pale = wall.clone().lerp(C.white, 0.5);
    girdle(t, t.deep, 1, 0.14, C.stone);
    for (const side of t.sides) {
      const l = side.l * unit,
        n = 2 * Math.floor(l / 11) + 1; // odd, as the door is in the middle of a wall and no pier may stand there
      if (l < 5) continue;
      for (let i = 0; i < n; i++) {
        const [a, b] = [i, i + 1].map((k) => (k / n) * l);
        pane(t, side, a + 0.5, b - 0.5, t.tall - 3.4, t.tall - 1.1, 0.06, C.white);
        pane(t, side, a + 0.65, b - 0.65, t.tall - 3.25, t.tall - 1.25, 0.1, C.glass);
        pane(t, side, a + 0.5, b - 0.5, t.tall - 4.5, t.tall - 3.7, 0.06, mark);
      }
      for (let i = 0; i <= n; i++) {
        const m = Math.min(l - 0.3, Math.max(0.3, (i / n) * l));
        t.block(side, m - 0.3, m + 0.3, -0.1, 0.36, t.deep, t.tall - 0.4, pale);
      }
    }
    vaults(t);
  }

  function near(t, front, shrubs) {
    const { side, s, free, deep } = front,
      half = bayOf(front),
      base = wayIn(t, { side, s, free: free + PROUD }, { half: half - 1.2, tall: 3.2, deep: 3, wall: PROUD, lobby: false, posts: 2 });
    // The name goes below the clock.
    name(t, side, s, 2 * half - 1.4, t.tall - 1.05, 1.35, PROUD + 0.14, plate);
    if (!compact) {
      // Bars that part the windows, and the rail before them.
      for (const [a, b] of roomsOf(t, side, front))
        for (const [y0, y1] of floorsOf(t)) {
          const [from, to] = [a + 0.45, b - 0.45];
          for (const k of [0.25, 0.75]) pane(t, side, from + (to - from) * k - 0.05, from + (to - from) * k + 0.05, y0 + SILL, y1 - LINTEL, 0.14, C.white);
          pane(t, side, from, to, y0 + SILL + 0.55, y0 + SILL + 0.63, 0.15, C.white);
        }
    }
    if (deep < 5) return;
    for (let i = 0; i < 2; i++) t.block(side, s - half - i * 0.45, s + half + i * 0.45, PROUD, PROUD + 3.4 + i * 0.5, -0.6, 0.3 - i * 0.15, C.step, { base });
    planters(t, { ...front, deep: Math.min(deep, 8) }, shrubs, half + 1.5);
    if (deep < 11) return;
    // The platform at the edge of the yard: stairs at both ends, and a roof.
    const [wide, thick, high] = PLATFORM,
      [o0, o1] = [deep - 0.8 - thick, deep - 0.8],
      foot = Math.max(...[-1, 0, 1].map((k) => ground(...t.at(side, s + k * wide, (o0 + o1) / 2))));
    t.block(side, s - wide, s + wide, o0, o1, -0.6, high, C.stone, { base: foot, top: C.paving });
    for (const way of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const [a, b] = [s + way * (wide + i * 0.4), s + way * (wide + (i + 1) * 0.4)].sort((p, q) => p - q);
        t.block(side, a, b, o0 + 0.6, o1 - 0.6, -0.6, high * (0.75 - i * 0.25), C.step, { base: foot });
      }
    t.canopy(side, s - wide + 0.3, s + wide - 0.3, o1, high + 3, foot, { from: o0, thick: 0.28, color: t.b.tones.mark, posts: 2, inset: 0.4 });
    for (const m of [s - wide + 0.7, s + wide - 0.7]) t.block(side, m - 0.13, m + 0.13, o0 + 0.4, o0 + 0.66, high, high + 3, C.steel, { base: foot });
    flags(t, front, wide + 3, 3);
  }
  return { shape, near };
}
