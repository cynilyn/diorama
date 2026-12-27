import { footprint } from "./building-types.js";
import { FINISH } from "./roof-finish.js";

// The small public houses of a Korean town: the post office with its red fin, the police box with its blue band and
// a beacon, and the hall of a village with a gabled roof, a deck to sit on and the loudspeakers that wake everybody.
// Drawn as the other small places, see known-small.js, whose tools come as `kit`.

const SOLID = -1,
  LIT = -3,
  CLOTH = -4;
/** Metres of the forecourt to both sides of its middle, and how deep it is. */
export const OFFICE_COURTS = { post: [8, 7], police: [9, 8], hall: [10, 8] };
const SIGN = 3.75; // metres up to the middle of the band with the name

export function createOffices({ C, unit, vertical, ground, compact, levelOf, wayIn, girdle, planters, frontOf, depthOf, roomFor, roofTop, gable, window, same }) {
  const level = (t, side, s, o) => ground(...t.at(side, s, o)),
    bandAt = (t) => Math.min(SIGN, t.tall - 0.65);
  /** The band above the ground floor, on the front only, which carries the name. */
  function band(t, { side, s }, color) {
    const y = bandAt(t);
    t.block(side, 0, side.l * unit, 0, 0.24, y - 0.6, y + 0.6, color, { base: levelOf(t, side, s, 2) });
  }

  function post(t) {
    const front = frontOf(t),
      { side } = front,
      l = side.l * unit,
      { mark, parts } = t.b.tones,
      end = t.seed < 0.5 ? 1.3 : l - 1.3;
    band(t, front, mark);
    girdle(t, t.tall - 0.3, t.tall + 0.05, 0.12, parts.trim, { top: t.b.tones.roof });
    // The fin is what one looks for from the end of the street.
    t.block(side, end - 0.9, end + 0.9, -0.6, 0.55, t.deep, t.tall + 2.4, mark); // down to the lowest ground
    t.block(side, end - 0.55, end + 0.55, 0.5, 0.62, t.tall + 0.5, t.tall + 1.6, C.white);
  }
  function postNear(t, front, shrubs) {
    const { side, s, length, free } = front,
      { mark } = t.b.tones;
    wayIn(t, { ...front, free: Math.min(free, 4.5) }, { half: Math.min(2.2, length / 2 - 2.4), tall: 2.65, deep: 1.7, posts: 0, color: t.b.tones.parts.trim });
    // Letter boxes for this town and for the others.
    if (free > 2.2) for (const m of [3.5, 4.2]) {
      const at = s + (t.seed < 0.5 ? 1 : -1) * m;
      if (at < 0.5 || at > side.l * unit - 0.5) continue;
      const base = level(t, side, at, 0.95);
      t.block(side, at - 0.27, at + 0.27, 0.7, 1.2, -0.3, 1.25, mark, { base });
      if (!compact) t.block(side, at - 0.2, at + 0.2, 1.18, 1.23, 0.88, 0.98, C.dark, { base });
    }
    roofTop(t, side, []);
    planters(t, front, shrubs, 4.6);
  }

  function police(t) {
    const front = frontOf(t),
      { side } = front,
      { mark, parts } = t.b.tones,
      deep = depthOf(t, front);
    band(t, front, mark);
    girdle(t, t.tall - 0.75, t.tall - 0.3, 0.1, mark);
    girdle(t, t.tall - 0.12, t.tall + 0.06, 0.14, parts.trim, { top: t.b.tones.roof });
    // A mast for the radio, at the back.
    const l = side.l * unit,
      spot = roomFor(t, side, 0.6, 0.6, [[l - 1.6, 1.6 - deep], [1.6, 1.6 - deep], [l / 2, -deep / 2]]);
    if (!spot) return;
    const [s, o] = spot;
    t.block(side, s - 0.09, s + 0.09, o - 0.09, o + 0.09, t.tall, t.tall + 6.5, C.steel);
    for (const y of [4.2, 5.4]) t.block(side, s - 0.75, s + 0.75, o - 0.05, o + 0.05, t.tall + y, t.tall + y + 0.12, C.steel);
  }
  function policeNear(t, front, shrubs) {
    const { side, s, length, free, deep } = front,
      half = Math.min(2, length / 2 - 1.2),
      base = wayIn(t, { ...front, free: Math.min(free, 4.5) }, { half, tall: 2.65, deep: 1.6, posts: 0, color: C.white }),
      out = Math.max(0.6, Math.min(1.6, free - 1));
    // The beacon over the door, half red and half blue, is lit at night.
    for (const [way, color] of [[-1, C.alarm], [1, t.b.tones.mark]]) t.block(side, s + way * 0.45 - 0.45, s + way * 0.45 + 0.45, out - 0.2, out + 0.2, 3.15, 3.5, color, { base, kind: LIT });
    // Bollards keep cars off the door.
    if (!compact && deep > 5) for (const m of [-3.6, -1.2, 1.2, 3.6]) {
      if (Math.abs(m) > front.half) continue;
      t.block(side, s + m - 0.13, s + m + 0.13, deep - 0.9, deep - 0.64, -0.3, 0.85, t.b.tones.parts.warn, { base: levelOf({ ...t, at: (o, a, b) => t.at(o, a, b + deep - 1.4) }, side, s + m, 0.1) });
    }
    roofTop(t, side, []);
    planters(t, front, shrubs, 4.6);
  }

  /** Whether an outline fills the rectangle along its first wall. */
  function rectangular(p) {
    const [a, b] = p,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      [wide, deep] = [([x, z]) => x * u + z * v, ([x, z]) => z * u - x * v].map((of) => Math.max(...p.map(of)) - Math.min(...p.map(of)));
    return footprint(p, 1) > 0.95 * wide * deep;
  }
  const EAVE = 4.4; // metres a hall is high at most, up to its eaves
  const eaveOf = (t) => Math.min(t.tall, EAVE),
    porchOf = ({ free }) => Math.max(1, Math.min(2.3, free - 0.8)); // metres it reaches out
  function hall(t) {
    const front = frontOf(t),
      { side, s } = front,
      { wall, roof, parts } = t.b.tones,
      eave = eaveOf(t),
      across = Math.min(...t.sides.map((o) => o.l)) * unit;
    t.batch.add(t.b.p, t.foot, t.up(eave), (t.up(eave) - t.foot) / vertical, wall, roof, SOLID, { finish: FINISH.clad, style: t.b.clad });
    // A gable spans a rectangle only. Over any other outline the roof is flat.
    if (rectangular(t.b.p)) gable(t, { eave, rise: Math.min(3.2, across * 0.26), over: 0.8, clad: t.b.clad });
    else girdle(t, eave - 0.25, eave + 0.1, 0.3, parts.trim, { top: roof });
    for (const o of t.sides) {
      const l = o.l * unit,
        count = Math.max(1, Math.floor((l - 1.2) / (compact ? 5.6 : 3.4)));
      if (l < 4) continue;
      for (let i = 0; i < count; i++) {
        const m = ((i + 0.5) / count) * l;
        if (!same(o, side) || Math.abs(m - s) > 3.3) window(t, o, m, 1.1, 1.7, 1.4, { frame: parts.trim, share: 0.5 });
      }
    }
    // The mast with its horns stands at the end of the front. Whoever comes to the village hears of it.
    const end = front.start + (t.seed < 0.5 ? 0.6 : front.length - 0.6),
      out = 1.5,
      top = 9;
    if (front.free < 2.6) return;
    const base = level(t, side, end, out);
    t.block(side, end - 0.09, end + 0.09, out - 0.09, out + 0.09, -0.4, top, C.steel, { base });
    for (const way of [-1, 1]) {
      t.block(side, end + way * 0.5 - 0.42, end + way * 0.5 + 0.42, out - 0.1, out + 0.12, top - 0.65, top - 0.4, C.steel, { base });
      t.block(side, end + way * 0.95 - 0.12, end + way * 0.95 + 0.12, out - 0.38, out + 0.4, top - 0.9, top - 0.15, C.pale, { base });
    }
  }
  function hallNear(t, front) {
    const { side, s, deep } = front,
      { parts } = t.b.tones,
      l = side.l * unit,
      base = levelOf(t, side, s, 2.4),
      out = porchOf(front);
    // A porch on two posts over sliding doors, with the shoes left before them.
    t.block(side, s - 1.7, s + 1.7, -0.2, 0.12, 0.1, 2.6, C.warm, { base, kind: LIT });
    for (const k of [-1.7, 0, 1.7]) t.block(side, s + k - 0.07, s + k + 0.07, 0.1, 0.2, 0.1, 2.6, parts.trim, { base });
    t.block(side, s - 2.2, s + 2.2, 0.1, out, -0.5, 0.16, C.step, { base });
    t.canopy(side, s - 2.4, s + 2.4, out + 0.2, 2.6, base, { color: parts.trim, thick: 1, posts: 2, inset: 0.5 });
    // The deck where the old people sit, away from the mast.
    const way = t.seed < 0.5 ? 1 : -1,
      m = s + way * 4.6,
      reach = 1.25;
    if (deep > 4 && m - reach > 0 && m + reach < l) {
      const low = level(t, side, m, 2.2);
      t.block(side, m - reach, m + reach, 1.3, 3.1, 0.34, 0.46, parts.deck, { base: low });
      for (const a of [-1, 1]) for (const b of [1.45, 2.95]) t.block(side, m + a * (reach - 0.15) - 0.07, m + a * (reach - 0.15) + 0.07, b - 0.07, b + 0.07, -0.3, 0.34, parts.deck, { base: low });
    }
  }

  return {
    shapes: { post, police, hall: (t) => (hall(t), true) },
    closeups: { post: postNear, police: policeNear, hall: hallNear },
    plates: {
      post: { board: "#a83a30", ink: "#f7f1e6", shine: [0.15, 1] },
      police: { board: "#2f4f7a", ink: "#f4f5f2", shine: [0.15, 1] },
      hall: { board: "#6d4c36", ink: "#f3e9d4", shine: [0.1, 0.6] },
    },
    names: {
      post: (t, { s, length }) => ({ s, y: bandAt(t), wide: Math.min(7, length - 4.2), tall: 0.95, out: 0.28 }),
      police: (t, { s, length }) => ({ s, y: bandAt(t), wide: Math.min(7, length - 1.6), tall: 0.95, out: 0.28 }),
      hall: (t, front) => ({ s: front.s, y: 3.1, wide: 4.4, tall: 0.74, out: porchOf(front) + 0.24 }), // on the porch, as the eaves hide the wall
    },
  };
}
