// The yard of a bus terminal: before a wall with a street that is not its front, coaches stand nose to a
// platform below a long roof, with yellow lines between them, and drive out by two ways over the pavement.
// Where no wall leaves room for that there is no yard, and no coach either, as none would get there.
// Lengths are in metres along the wall (`s`) and before it (`o`).

import { within } from "./known-places.js";

/** What hangs above the bays. All words are on one sheet, which region.js draws beforehand. */
export const BAY_NUMBERS = ["1", "2", "3", "4", "5", "6", "7", "8"];
/** Metres of a yard: from its wall to the pavement, each bay, and the platform. */
export const BUS_YARD = { least: 25, most: 42, bay: 4.4, platform: 3.8, gate: 3.4 };
const REACH = 52, // that a street may be away
  EVEN = 0.035, // slope of the ground that coaches stand on, at most
  SKEW = 3, // that a street may come closer at one end of the yard than at the other
  ROOF = 4.6,
  COACH = { long: 11.6, wide: 2.5, tall: 3.4 },
  FLAT = 0.8; // as flat as cars are drawn

/**
 * The yard of each terminal among `known`, or none: { building, side, from, to, out, bays, ways }, `bays` being
 * their middles and `ways` those of the two openings to the street. `around(building, metres)` gives two
 * questions about a place [x, z]: `street`, the metres that the pavement of a street takes there, or null, and `shut`,
 * whether something else is in the way. `height` is that of the ground in metres.
 */
export function planBusYards(known, { sidesOf, at, unit, around, height }) {
  return known.flatMap((building) => {
    const { front } = building;
    if (building.known.kind !== "terminal" || !front) return [];
    const { street, shut } = around(building, REACH + 2);
    const plans = sidesOf(building).flatMap((side) => {
      const l = side.l * unit,
        count = Math.min(BAY_NUMBERS.length, Math.floor((l - 4) / BUS_YARD.bay));
      if (side === front.side || side.nx * front.side.nx + side.nz * front.side.nz > 0.7 || count < 4) return [];
      const half = (count * BUS_YARD.bay) / 2 + 1.6,
        [from, to] = [l / 2 - half, l / 2 + half],
        ends = [];
      for (let s = from; s <= to + 0.01; s += (to - from) / Math.ceil((to - from) / 2)) {
        let end = null;
        for (let o = 1; o <= REACH && end === null; o++) {
          const [x, z] = at(side, s, o),
            pavement = street(x, z);
          if (pavement !== null) end = o - 1 - pavement;
          else if (shut(x, z)) return [];
        }
        if (end === null) return [];
        ends.push(end);
      }
      const out = Math.min(...ends);
      if (out < BUS_YARD.least || out > BUS_YARD.most || Math.max(...ends) - out > SKEW) return [];
      const corners = [[from, 1], [to, 1], [from, out], [to, out]].map(([s, o]) => height(...at(side, s, o)));
      if ([[0, 1, to - from], [2, 3, to - from], [0, 2, out], [1, 3, out]].some(([i, k, l]) => Math.abs(corners[i] - corners[k]) > EVEN * l + 0.01)) return [];
      return [{
        building, side, from, to, out,
        bays: Array.from({ length: count }, (_, i) => l / 2 + (i - (count - 1) / 2) * BUS_YARD.bay),
        ways: [from + BUS_YARD.gate + 0.6, to - BUS_YARD.gate - 0.6],
      }];
    });
    return plans.sort((a, b) => b.bays.length - a.bays.length || a.out - b.out).slice(0, 1);
  });
}

/** Where the masts of a yard stand along its bed. */
const mastsOf = ([a, b]) => (b - a > 2 * BUS_YARD.gate + 10 ? [a + BUS_YARD.gate + 2, b - BUS_YARD.gate - 2] : [(a + b) / 2]);
/** The points of the map that its lamps light: below the roof before every other bay, and below both masts. */
export const yardLamps = ({ side, out, bays, ways }, at) =>
  [...bays.filter((_, i) => i % 2).map((s) => [s - BUS_YARD.bay / 2, BUS_YARD.platform + 1]), ...mastsOf(ways).map((s) => [s, out - 3.1])].map(([s, o]) => at(side, s, o));

export function createTerminal({ C, unit, compact, noise, name, levelOf, pave, liveries }) {
  /** The roof of the platform, which is seen from afar. */
  function shelter(t, { side, bays }) {
    const [a, b] = [bays[0] - BUS_YARD.bay / 2, bays.at(-1) + BUS_YARD.bay / 2],
      base = levelOf(t, side, (a + b) / 2, (b - a) / 2);
    t.canopy(side, a, b, BUS_YARD.platform + 1.8, ROOF, base, { thick: 0.4, posts: Math.ceil(bays.length / 2) + 1, inset: 2.2 });
    t.block(side, a, b, BUS_YARD.platform + 1.8, BUS_YARD.platform + 1.95, ROOF - 0.1, ROOF + 0.7, t.b.tones.mark, { base });
    return base;
  }
  function yard(t, { side, from, to, out, bays, ways }, shrubs) {
    const { platform, bay, gate } = BUS_YARD,
      roof = levelOf(t, side, (bays[0] + bays.at(-1)) / 2, (bays.length * bay) / 2),
      strip = (s0, s1, o0, o1, color, lift) => pave(t, side, [s0, s1], [o0, o1], () => color, { size: 4, lift }),
      [first, last] = [bays[0] - bay / 2, bays.at(-1) + bay / 2],
      empty = Math.floor(t.seed * bays.length); // the coach from there is on its way out
    pave(t, side, [from, to], [platform, out], (i, j) => (noise(i * 3 + 1, j) < 0.3 ? C.roofway2 : C.roofway), { size: 4, lift: 0.0025 });
    // Yellow lines between the bays, and white ones where the coaches wait for the street.
    for (let i = 0; i <= bays.length; i++) strip(first + i * bay - 0.08, first + i * bay + 0.08, platform + 0.4, platform + 13.2, C.loading, 0.0031);
    for (const s of ways) strip(s - gate + 0.4, s + gate - 0.4, out - 1.5, out - 1.1, C.line, 0.0031);
    // The platform with its yellow edge, doors into the hall and benches.
    bays.forEach((s, i) => {
      // As high as the ground at its bay, so that people stand on it and it does not float.
      const base = levelOf(t, side, s, bay / 2);
      t.block(side, s - bay / 2, s + bay / 2, 0, platform, -0.6, 0.3, C.stone, { base });
      t.block(side, s - bay / 2, s + bay / 2, platform - 0.55, platform - 0.2, 0.28, 0.34, C.loading, { base });
      if (i % 2) t.block(side, s - 1.5, s + 1.5, -0.2, 0.14, 0.2, 2.9, C.warm, { base, kind: -3 });
      else if (!compact) for (const [y0, y1, o0, o1] of [[0.5, 0.62, 0.5, 1], [0.7, 1.05, 0.42, 0.52]]) t.block(side, s - 1.3, s + 1.3, o0, o1, y0, y1, C.timber, { base });
      name(t, side, s, 1.3, ROOF - 0.75 + (roof - t.crest) / t.metre, 1.1, platform + 1.72, { board: "#24485c", ink: "#f4f1e8", shine: [0.4, 0.9] }, BAY_NUMBERS[bays.length - 1 - i]); // from the left, as people read them who look at the hall
      t.block(side, s - 0.65, s + 0.65, platform + 1.5, platform + 1.7, ROOF - 1.35, ROOF, C.dark, { base: roof });
      if (i !== empty && noise(s, t.seed) > 0.15) coach(t, side, s, platform + 0.5, false, liveries[(i * 3 + Math.floor(t.seed * 9)) % liveries.length]);
    });
    const lane = platform + 14.6;
    if (out > lane + COACH.wide + 2.6) coach(t, side, (from + to) / 2 - COACH.long * 0.2, lane, true, liveries[Math.floor(t.seed * 7) % liveries.length]);
    // A bed closes the yard between its two openings.
    const [a, b] = [ways[0] + gate + 1, ways[1] - gate - 1];
    if (b - a < 3.9) return;
    for (let s = a; s < b - 0.1; s += (b - a) / Math.ceil((b - a) / 6)) {
      const e = Math.min(b, s + (b - a) / Math.ceil((b - a) / 6)),
        low = levelOf({ at: (o, u) => t.at(o, u, out - 1) }, side, (s + e) / 2, (e - s) / 2);
      t.block(side, s, e, out - 1.7, out - 0.3, -0.5, 0.42, C.stone, { base: low, top: C.turf });
      for (let i = 0; !compact && i < 5; i++) {
        const n = noise(s + i, t.seed),
          [x, z] = t.at(side, s + ((i + 0.5) * (e - s)) / 5, out - 1);
        shrubs.push([x, low + 0.4 * t.metre, z, (0.5 + 0.25 * n) / unit, C.leaf, n * 6.28, 0.8]);
      }
    }
  }
  /** A coach whose nose is at `o` and looks at the wall, or, if it is `along`, whose tail is at `s` and which drives along it. */
  function coach(t, side, s, o, along, paint) {
    const w = COACH.wide / 2,
      corners = along ? [[0, 0], [COACH.long, 0], [0, COACH.wide], [COACH.long, COACH.wide]] : [[-w, 0], [w, 0], [-w, COACH.long], [w, COACH.long]],
      base = Math.max(...corners.map(([a, c]) => t.ground(...t.at(side, s + a, o + c)))) + 0.05 * t.metre,
      // Across from its middle, and from its nose to its tail.
      put = (a, b, c, d, y0, y1, color, look) => {
        const box = along ? [s + COACH.long - d, s + COACH.long - c, o + w + a, o + w + b] : [s + a, s + b, o + c, o + d];
        t.block(side, ...box, y0 * FLAT, y1 * FLAT, color, { base, ...look });
      },
      { long: l, tall: h } = COACH;
    for (const k of [-1, 1]) for (const c of compact ? [2.6] : [2.6, 8.2]) {
      // Its body is level, and its wheels go down to the ground.
      const [x, z] = along ? t.at(side, s + COACH.long - c - 0.5, o + w + k * w) : t.at(side, s + k * w, o + c + 0.5);
      put(k * (w - 0.14) - 0.17, k * (w - 0.14) + 0.17, c, c + 0.95, Math.min(0, (t.ground(x, z) - base) / t.metre / FLAT), 0.98, C.tyre);
    }
    put(-w, w, 0.12, l, 0.35, h, C.white);
    put(-w - 0.03, w + 0.03, 0.9, l - 0.5, 1.7, 2.75, C.dark, { top: C.white }); // windows
    put(-w - 0.02, w + 0.02, 0.08, l + 0.02, 0.75, 1.3, paint, { top: C.white });
    put(-w + 0.12, w - 0.12, 0, 0.3, 1.3, 3.05, C.dark, { top: C.white }); // windscreen
    if (compact) return;
    put(-w - 0.02, w + 0.02, l * 0.62, l + 0.02, 1.3, 1.7, paint, { top: C.white });
    put(-w + 0.3, w - 0.3, l - 0.1, l + 0.04, 1.9, 2.7, C.dark); // rear window
    put(-0.8, 0.8, 3.4, 5.8, h, h + 0.22, C.steel);
    put(-0.6, 0.6, 7.4, 8.8, h, h + 0.16, C.steel);
    for (const k of [-1, 1]) put(k * 0.9 - 0.2, k * 0.9 + 0.2, 0, 0.14, 0.75, 1, C.warm, { kind: -3 });
    for (const k of [-1, 1]) put(k * (w + 0.2) - 0.1, k * (w + 0.2) + 0.1, -0.12, 0.1, 1.9, 2.7, C.dark); // mirrors
  }
  /** Masts at both ends of the bed, or one in the middle of a short one, with an arm over the yard. */
  function masts(t, { side, out, ways }) {
    for (const s of mastsOf(ways)) {
      const base = t.ground(...t.at(side, s, out - 1));
      t.block(side, s - 0.09, s + 0.09, out - 1.1, out - 0.9, 0, 7, C.dark, { base });
      t.block(side, s - 0.07, s + 0.07, out - 3, out - 1, 6.86, 7, C.dark, { base });
      t.block(side, s - 0.22, s + 0.22, out - 3.6, out - 2.6, 6.8, 7, C.warm, { base, kind: -3, top: C.dark });
    }
  }
  /** Who waits on the platform or walks along it, as placePeople() wants them. */
  function waiting({ building, side, bays }, at) {
    const seed = noise(...building.p[0]);
    return bays.flatMap((s, i) => [0, 1].flatMap((k) => {
      const [n, m] = [noise(i + 0.3 + k, seed), noise(seed, i * 2.7 + k)];
      if (n > (compact ? 0.35 : 0.7)) return [];
      const [x, z] = at(side, s + (k ? 1 : -1) * (0.5 + m), 1.6 + 1.2 * n),
        walking = m > 0.7,
        way = n > 0.3 ? 1 : -1;
      return [{ x, z, ...(walking ? { ux: way * side.ux, uz: way * side.uz } : { ux: side.nx, uz: side.nz }), walking, look: m }];
    }));
  }
  return { shelter, yard: (...of) => (yard(...of), masts(...of)), waiting };
}
