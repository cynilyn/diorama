import { travelOf } from "./road-flow.js";
import { METRES } from "./walk-path.js";

// The barriers along both edges of every drawn bridge. They have a real thickness and
// leave the places open where another carriageway joins the deck. Pure numbers, without a
// scene; addBridges() in region.js draws them.

export const PARAPET = 1.5, // metres from the carriageway to the outside of the deck
  BARRIER = 0.4, // metres that the parapet is thick; walkers stop 0.3 m before it
  RIM = 0.011; // units from the deck up to the top of the parapet
const STEP = 3, // metres between two places that are looked at
  LEAST = 6, // metres; shorter scraps between two carriageways would look lost
  LEVEL = 0.03, // units; what passes higher or lower does not join
  ALONG = 0.95, // cosine of the angle within which two roads run side by side
  CELL = 0.5; // units

const mix = (a, b, t) => a + (b - a) * t;

/** Whether two roads that run along each other, by the cosine `along`, carry opposite traffic. */
export const opposed = (a, b, along) => Math.abs(along) > ALONG && along * travelOf(a) * travelOf(b) < 0;
/**
 * One side of a deck at its point `i`, 0 for the right: [metres to the edge, metres that the
 * barrier is thick, whether it is half of a median]. deck-edges.js plans `sides`; without them
 * a deck has whole parapets.
 */
export const sideOf = ({ w, sides }, i, k) => sides?.[i][k] ?? [w / 2 + PARAPET, BARRIER, false];

/**
 * Where barriers stand, for `decks` as { road, levels, across } with the normals of
 * deckNormals(), and all `roads` of the map. The result holds for each deck and each
 * segment of it both sides, right first, as lists of [from, to] between 0 and 1.
 */
export function planParapets(decks, roads, ground) {
  const levelsOf = new Map(decks.map(({ road, levels }) => [road, levels]));
  const cells = new Map(),
    key = (i, j) => (i + 4096) * 8192 + j + 4096;
  for (const road of roads) {
    if (road.kind === "path" || road.kind === "runway" || road.w < 4) continue;
    const levels = levelsOf.get(road),
      reach = (road.w / 2 + 1) / METRES;
    for (let i = 1; i < road.p.length; i++) {
      const [a, b] = [road.p[i - 1], road.p[i]],
        item = { road, a, b, reach, y: levels && [levels[i - 1], levels[i]] };
      for (let u = Math.floor((Math.min(a[0], b[0]) - reach) / CELL); u <= Math.floor((Math.max(a[0], b[0]) + reach) / CELL); u++)
        for (let v = Math.floor((Math.min(a[1], b[1]) - reach) / CELL); v <= Math.floor((Math.max(a[1], b[1]) + reach) / CELL); v++) {
          const k = key(u, v);
          if (cells.has(k)) cells.get(k).push(item);
          else cells.set(k, [item]);
        }
    }
  }
  /** Whether another carriageway lies at x, z on the height of a deck. */
  const joined = (own, ox, oz, x, z, y) =>
    (cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []).some(({ road, a, b, reach, y: ends }) => {
      if (road === own) return false;
      const dx = b[0] - a[0],
        dz = b[1] - a[1];
      const along = (ox * dx + oz * dz) / (Math.hypot(ox, oz) * Math.hypot(dx, dz) || 1);
      // Nobody changes over to the oncoming traffic, nor to a street on the ground beside a ramp.
      if (ends ? opposed(own, road, along) : Math.abs(along) > ALONG) return false;
      const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
      // Not beyond its ends, where the same road goes on under another number.
      if (t < 0 || t > 1 || Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) >= reach) return false;
      return Math.abs((ends ? mix(...ends, t) : ground(x, z)) - y) < LEVEL;
    });

  return decks.map(({ road, levels, across }) => {
    const { p } = road;
    const sides = [1, -1].map((side, which) => {
      /** From the middle of the deck to that of the barrier. */
      const edges = p.map((_, i) => {
        const [reach, thick] = sideOf(road, i, which);
        return (reach - thick / 2) / METRES;
      });
      // Stretches along the whole deck first, in metres, so that scraps can be told.
      const at = [0],
        runs = [];
      let open = null;
      for (let i = 1; i < p.length; i++) {
        const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * METRES,
          n = Math.max(1, Math.ceil(l / STEP));
        at.push(at[i - 1] + l);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n,
            [x, z] = [0, 1].map((m) =>
              mix(p[i - 1][m], p[i][m], t) + mix(across[i - 1][m], across[i][m], t) * side * mix(edges[i - 1], edges[i], t));
          if (joined(road, p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], x, z, mix(levels[i - 1], levels[i], t))) open = null;
          else if (open) open[1] = at[i - 1] + (l * (k + 1)) / n;
          else runs.push((open = [at[i - 1] + (l * k) / n, at[i - 1] + (l * (k + 1)) / n]));
        }
      }
      const kept = runs.filter(([from, to]) => to - from >= Math.min(LEAST, at.at(-1) * 0.9));
      return at.slice(1).map((end, i) => {
        const start = at[i],
          l = end - start || 1;
        return kept
          .filter(([from, to]) => from < end - 1e-6 && to > start + 1e-6)
          .map(([from, to]) => [Math.max(0, (from - start) / l), Math.min(1, (to - start) / l)]);
      });
    });
    return sides[0].map((right, i) => [right, sides[1][i]]);
  });
}
