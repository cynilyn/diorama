// What grows at the walls that hold the yards of a hillside: creepers that hang over their edge, and a narrow bed at
// their foot, where the paving of the lane never reached. Both follow a wall, so that no green lies about for no reason.
// Lengths are in metres unless noted, points in map units.

import { Color } from "three";

const LEAST = 1, // metres of wall that creepers need below them
  RIM = 0.7, // of a side of a yard, below which the house itself stands at the wall
  STEP = 0.45, // from one place along a wall to the next
  STEPS = 0.7, // that stay clear beside the steps
  BED = [0.06, 0.9], // from the wall
  LONG = 1.8, // of the shortest bed
  PASS = 1.2; // from a bed to the next house
const SHARE = { creeper: 0.5, bed: 0.85 };
const leaves = ["#4c7a34", "#5d8b3a", "#3f6b33", "#6f9440", "#557f38"].map((hex) => new Color(hex));
const hash = (x, z, salt) => {
  const n = Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453;
  return n - Math.floor(n);
};

/**
 * Pure. { rings, shrubs }: rings to fill on the ground, and all that grows there and on the walls as shrubs of thicket(),
 * [x, y, z, radius, color, turn, height] in units. `terraces` are those of planTerraces() with their `index`, and
 * `free(x, z, metres, house)` tells where nobody walks or drives within some metres, nor lives within `house` metres.
 */
export function planWallGreens(terraces, index, { ground, unit, vertical, free, compact = false }) {
  const rings = [],
    shrubs = [];
  for (const terrace of terraces) {
    const { edges, sides, level, way } = terrace;
    edges.forEach((edge, k) => {
      if (sides[k].deep < RIM || edge.l < 2 * LONG) return;
      const own = (salt) => hash(edge.a[0] * unit, edge.a[1] * unit, salt + k),
        n = Math.floor((edge.l - 0.4) / STEP),
        spots = Array.from({ length: n + 1 }, (_, i) => {
          const s = 0.2 + ((edge.l - 0.4) * i) / n,
            [x, z] = edge.at(s, 0.45),
            next = index.at(...edge.at(s, 0.5));
          return {
            s, x, z,
            high: (level - ground(x, z)) / vertical,
            open: !(k === way?.edge && s > way.hole[0] - STEPS && s < way.hole[1] + STEPS) && !(next && next !== terrace),
          };
        });
      /** Whether each spot is free. That takes time to tell, so only every third is asked for, and those between follow both. */
      const clear = (...room) => {
        const last = spots.length - 1,
          asked = spots.map(({ x, z, open }, i) => (i % 3 && i < last ? null : open && free(x, z, ...room)));
        return spots.map(({ open }, i) => asked[i] ?? (open && asked[i - (i % 3)] && asked[Math.min(last, i - (i % 3) + 3)]));
      };
      if (own(1) < SHARE.creeper) {
        // They hang from one part of the wall, longest in its middle.
        const long = Math.min(edge.l, 2.5 + 5 * own(5)),
          from = (edge.l - long) * own(9),
          hangs = clear(...[0.25, 0.4].map((n) => n * (compact ? 1.4 : 1)));
        spots.forEach(({ s, high }, i) => {
          if (!hangs[i] || high < LEAST || s < from || s > from + long || (compact && i % 2)) return;
          const deep = Math.min(high - 0.3, (0.35 + 1.5 * Math.sin(((s - from) / long) * Math.PI)) * (0.6 + 0.6 * hash(s, own(3), 2)));
          const tone = Math.floor(own(4) * leaves.length); // one plant, with a few leaves of another tone
          for (let y = 0.15 - 0.3 * hash(s, own(4), 6), row = 0; y > -deep; y -= (0.3 + 0.18 * hash(s, row, 5)) * (compact ? 1.5 : 1), row++) {
            const [x, z] = edge.at(s + 0.5 * (hash(s, row, 7) - 0.5), row ? -0.06 + 0.1 * hash(s, row, 4) : -0.08),
              r = (0.34 + 0.22 * hash(s, row, 8)) * (compact ? 1.4 : 1),
              leaf = leaves[(tone + (hash(s + own(4), row, 9) < 0.3 ? 1 : 0)) % leaves.length];
            shrubs.push([x, level + (y - 0.2) * vertical, z, r / unit, leaf, hash(s, row, 10) * 6.283, 0.95]);
          }
        });
      }
      if (own(13) > SHARE.bed) return;
      const room = clear(0.5, PASS),
        grows = spots.map(({ high }, i) => room[i] && high > 0.3);
      for (let i = 0; i < spots.length;) {
        let j = i;
        while (j < spots.length && grows[j]) j++;
        if ((j - 1 - i) * STEP >= LONG) {
          const line = spots.slice(i, j),
            wide = (m) => BED[1] * Math.min(1, 0.45 + 0.3 * Math.min(m, line.length - 1 - m)) * (0.88 + 0.12 * Math.sin(m * 1.3 + 9 * own(6)));
          rings.push([...line.map(({ s }) => edge.at(s, BED[0])), ...line.map(({ s }, m) => edge.at(s, wide(m))).reverse()]);
          line.forEach(({ s }, m) => {
            const roll = hash(s, own(7), 11);
            // In drifts, with gaps between them.
            if (roll > 0.5 + 0.5 * Math.sin(s * 0.9 + 9 * own(8)) || (compact && m % 2)) return;
            const r = Math.min(wide(m) / 2, (compact ? 0.32 : 0.26) + 0.2 * hash(s, own(8), 13)),
              [x, z] = edge.at(s, BED[0] + r + 0.15 * hash(s, own(8), 12));
            shrubs.push([x, ground(x, z) - r * 0.15 * vertical, z, r / unit, leaves[Math.floor(hash(s, own(8), 15) * leaves.length)], hash(s, own(8), 16) * 6.283, 0.8 + 0.3 * hash(s, own(8), 17)]);
          });
        }
        i = j + 1;
      }
    });
  }
  return { rings, shrubs };
}

/** At most `most` of a `list`, taken evenly from all of it. */
export const thinned = (list, most) => (list.length <= most ? list : Array.from({ length: most }, (_, i) => list[Math.floor((i * list.length) / most)]));
