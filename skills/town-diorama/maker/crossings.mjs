// Zebra crossings of a town. Those at the lights are told by stops.mjs. Between them people also want to
// cross where they leave a car park or an estate, and walk no more than a minute to do so. Such a crossing has no
// lights: drivers give way there, see engine/traffic.js.
import { along, between, gap, lengthOf, toLine } from "./geometry.mjs";
import { exitsOf } from "./taken.mjs";
import { streamOf } from "./water.mjs";

/** Metres to the next crossing along a street from which on another one is wanted. */
export const WALK = 55;
const NEAR = [11, 48], // from the middle of the way in to the crossing
  MOUTH = 8, // to the side of any mouth
  LIT = 45, // to a junction with lights, where cars queue
  STOP = 15, // to the middle of a bus stop, whose bus would hide who steps out
  END = 22, // to the end of a street or the edge of the town
  PUMPS = 26, // to a petrol station, which has ways in of its own
  MOST = 4, // lanes
  STRAIGHT = 0.95; // cosine of the bend on which drivers still see it

const placeOn = (p, q) => {
  const { i, at } = toLine(p, q);
  return lengthOf(p.slice(0, i)) + gap(p[i - 1], at);
};

/** More crossings for a plan, as [x, z] in metres, for the `mouths` { street, at, s } of its car parks and estates. */
export function crossingsAt(plan, mouths, { streets, stops, signals, crossings }) {
  const half = plan.size / 2,
    streams = plan.streams.map(streamOf),
    exits = exitsOf(plan),
    made = [];
  for (const { street, s: from } of mouths) {
    const { p, lanes } = street;
    // Without marked lanes people cross anywhere, and nobody crosses six of them without lights.
    if (!lanes || lanes > MOST) continue;
    const total = lengthOf(p),
      others = [...crossings, ...made].filter((q) => toLine(p, q).d < 1).map((q) => placeOn(p, q));
    if (others.some((s) => Math.abs(s - from) < WALK)) continue;
    const fits = (s) => {
      if (s < END || s > total - END || others.some((o) => Math.abs(o - s) < WALK / 2)) return false;
      const at = along(p, s);
      if (at.some((n) => Math.abs(n) > half - END) || signals.some((q) => gap(q, at) < LIT) || stops.some((q) => q && gap(q, at) < STOP) || plan.fuel.some((q) => gap(q, at) < PUMPS)) return false;
      const [a, b] = [-8, 8].map((m) => {
        const [q, r] = [along(p, s + m - 1), along(p, s + m + 1)];
        return [(r[0] - q[0]) / gap(q, r), (r[1] - q[1]) / gap(q, r)];
      });
      if (a[0] * b[0] + a[1] * b[1] < STRAIGHT) return false;
      const reach = street.w / 2 + 4,
        line = [-1, 1].map((k) => [at[0] - a[1] * k * reach, at[1] + a[0] * k * reach]);
      return !streets.some((o) => o !== street && o.kind !== "path" && !o.over && toLine(o.p, at).d < o.w / 2 + MOUTH) &&
        !streams.some((o) => toLine(o.p, at).d < o.reach + MOUTH) && !exits.some(({ ring }) => between(line, ring) < 2);
    };
    search: for (let d = NEAR[0]; d <= NEAR[1]; d++)
      for (const s of [from + d, from - d]) if (fits(s)) {
        made.push(along(p, s));
        break search;
      }
  }
  return made;
}
