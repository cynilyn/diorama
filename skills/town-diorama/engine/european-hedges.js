// What parts the fields of an old European town: hedgerows with a tall tree now and then, rows of fruit trees or of
// slim poplars, and a lone tree at the end of a border. All of it stands on the strips of grass between the plots.
import { Color } from "three";
import { BERM, FIELD, fieldPlots } from "./land-detail.js";

/** How many of a hundred borders between two plots have each. The others stay open, so that one still sees over the fields. */
const SHARE = { hedge: 20, fruit: 11, poplars: 6 };
const BUSH = 1.7, // metres from one bush of a hedgerow to the next
  GAP = 0.12, // of the bushes that are missing
  END = 5, // metres that the ends of a border stay free, where carts turn
  LONE = 0.28; // of the open borders that have a tree at their end
const LEAVES = ["#4f7a35", "#5d8a3c", "#6b9444", "#58803a"].map((hex) => new Color(hex)); // of the bushes
/** The `stand` of a tree that makes it one of a kind, by speciesAt() of urban-trees.js: `share` lies between the limits there. */
const kindOf = (share, tone) => (Math.floor(tone * 96) + share) / 97;
/** Metres from one tree to the next, and the radius of their crowns from … to. `slim` is how tall they are for that, `share` their kind. */
const TREES = {
  hedge: { every: 24, r: [2.6, 3.8], share: 0.55 },
  fruit: { every: 9, r: [1.7, 2.2], share: 0.95 },
  poplars: { every: 7.5, r: [1.5, 1.8], slim: 2, share: 0.2 },
  lone: { r: [3.6, 4.8], share: 0.66 },
};

/**
 * Their { trees, shrubs } over `fields` of { rings, box }, in units: trees as [x, z, r, tint, stand, height of the ground, slim]
 * and shrubs as those of wall-greens.js. `angleOf(rings)` is the way of the plots, `own(field)` tells of a point whether it is on that
 * field alone, and `free(x, z, metres)` whether nothing else stands there.
 */
export function planHedges(fields, { unit, ground, angleOf, own, free, compact, randomizer }) {
  const trees = [],
    shrubs = [];
  for (const field of fields) {
    const { rings, box: [x0, x1, z0, z1] } = field,
      on = own(field),
      angle = angleOf(rings),
      [u, v] = [Math.cos(angle), Math.sin(angle)],
      corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [(x * u + z * v) * unit, (z * u - x * v) * unit]),
      [from, to] = [Math.min, Math.max].map((pick) => [0, 1].map((k) => Math.floor(pick(...corners.map((q) => q[k])) / FIELD))),
      at = (s, t) => [(s * u - t * v) / unit, (s * v + t * u) / unit],
      plant = (kind, s, t, rand) => {
        const { r: [least, most], slim, share } = TREES[kind],
          [x, z] = at(s, t),
          r = least + (most - least) * rand(),
          tint = rand();
        if (on([x, z]) && free(x, z, 1.2)) trees.push([x, z, r / unit, tint, kindOf(share, tint), ground(x, z), slim]);
      };
    for (let i = from[0]; i <= to[0]; i++) for (let j = from[1]; j <= to[1]; j++) fieldPlots().forEach(({ x, z, d }, k) => {
      const rand = randomizer(1 + (((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) >>> 0)),
        s = i * FIELD + x - BERM / 2,
        t0 = j * FIELD + z + END,
        long = d - 2 * END,
        luck = rand() * 100,
        kind = luck < SHARE.hedge ? "hedge" : luck < SHARE.hedge + SHARE.fruit ? "fruit" : luck < SHARE.hedge + SHARE.fruit + SHARE.poplars ? "poplars" : null;
      if (!kind) {
        if (rand() < LONE) plant("lone", s, j * FIELD + z, rand);
        return;
      }
      const { every } = TREES[kind];
      for (let t = every * (0.3 + 0.4 * rand()); t < long; t += every * (kind === "hedge" ? 0.7 + 0.6 * rand() : 1)) plant(kind, s, t0 + t, rand);
      if (kind !== "hedge" || compact) return;
      for (let t = 0; t < long; t += BUSH) {
        const [missing, size, aside] = [rand(), rand(), rand()],
          [a, b] = at(s + 0.5 * (aside - 0.5), t0 + t);
        if (missing > GAP && on([a, b]) && free(a, b, 0.7)) shrubs.push([a, ground(a, b) - 0.1 / unit, b, (0.95 + 0.5 * size) / unit, LEAVES[Math.floor(aside * LEAVES.length)], size * 6.283, 0.9 + 0.35 * missing]);
      }
    });
  }
  return { trees, shrubs };
}
