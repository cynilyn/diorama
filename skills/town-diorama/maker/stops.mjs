// Where the buses stop. A plan tells roughly where, and on which side of the street. From there a stop
// moves along its street to the closest place where a bus is not in the way: not right before the lights,
// where it would hold up all who wait or turn, nor on the crossing behind them, nor at the mouth of a lane.
import { along, crossesOf, curve, gap, lengthOf, toLine } from "./geometry.mjs";
import { JOIN } from "./streets.mjs";
import { streamOf } from "./water.mjs";

/**
 * Metres from the middle of a junction with lights to a stop that a bus comes to behind it, and before it.
 * A Korean study of accidents finds 42 to 97 m right for broad streets (JAKO202213159366504).
 */
export const AFTER = 42,
  BEFORE = 50;
const MOUTH = 9, // metres from the side of a lane that comes in to the middle of a stop
  END = 14, // from the end of a street, or the edge of the town
  BANK = 6, // from the bank of a stream, where a bridge begins
  APART = 60, // between two stops on one side of a street
  REACH = 120, // that a stop moves at most
  STREET = 45; // from which a stop still belongs to a street

/** The lights of a plan, where two main streets meet, and a crossing on each arm of these places. */
export function lightsOf(plan) {
  const mains = plan.streets.filter(({ lanes }) => lanes).map(({ p, straight }) => ({ p: straight ? p : curve(p) })),
    signals = [],
    crossings = [];
  for (const [i, a] of mains.entries())
    for (const b of mains.slice(i + 1))
      for (const q of [a.p[0], a.p.at(-1), b.p[0], b.p.at(-1), ...crossesOf(a.p, b.p)])
        if (toLine(a.p, q).d < JOIN && toLine(b.p, q).d < JOIN && !signals.some((o) => gap(o, q) < 25)) signals.push(q);
  for (const q of signals)
    for (const { p } of mains) {
      const near = toLine(p, q);
      if (near.d >= JOIN) continue;
      const here = lengthOf(p.slice(0, near.i)) + gap(p[near.i - 1], near.at),
        total = lengthOf(p);
      for (const s of [here - 15, here + 15]) if (s >= 4 && s <= total - 4) crossings.push(along(p, s));
    }
  return { signals, crossings };
}

/**
 * The stops of a `plan`, in its order, as [x, z] in metres, or null for those that find no place.
 * `streets` are those of layOut(), and `signals` the junctions with lights.
 */
export function settleStops(plan, streets, signals) {
  const half = plan.size / 2,
    streams = plan.streams.map(streamOf),
    roads = streets.filter(({ kind, over }) => kind !== "path" && kind !== "service" && !over),
    settled = []; // { road, side, s }
  return plan.stops.map((q) => {
    // The street of a stop is a main one if there is one, as buses run there.
    const [found] = roads.map((road) => ({ road, near: toLine(road.p, q) }))
      .map((o) => ({ ...o, far: o.near.d - o.road.w / 2 + (o.road.lanes ? 0 : 5) }))
      .filter(({ near }) => near.d < STREET).sort((a, b) => a.far - b.far);
    if (!found) return q;
    const { road, near: { at, i, u } } = found,
      { p, w } = road,
      side = Math.sign((q[1] - at[1]) * u[0] - (q[0] - at[0]) * u[1]) || 1, // 1 is right of the line, whose traffic goes its way
      out = w / 2 + 1, // at the kerb: the engine steps back as far as its shelter needs
      from = placeOn(p, i, at),
      total = lengthOf(p);
    const joints = [];
    for (const other of roads)
      if (other !== road) for (const end of other.p) {
        const met = toLine(p, end);
        if (met.d < 0.1) joints.push({ s: placeOn(p, met.i, met.at), w: other.w, lit: signals.some((o) => gap(o, end) < 6) });
      }
    const free = (s) => {
      if (s < END || s > total - END) return null;
      const [a, b] = [along(p, s - 0.5), along(p, s + 0.5)],
        l = gap(a, b),
        [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        [x, z] = along(p, s),
        place = [x - uz * out * side, z + ux * out * side];
      if (place.some((n) => Math.abs(n) > half - END) || streams.some((o) => toLine(o.p, [x, z]).d < o.reach + BANK)) return null;
      if (settled.some((o) => o.road === road && o.side === side && Math.abs(o.s - s) < APART)) return null;
      const clear = joints.every((o) => {
        const behind = (s - o.s) * side; // metres that a bus has come since then
        return o.lit ? behind > AFTER || behind < -BEFORE : Math.abs(behind) > o.w / 2 + MOUTH;
      });
      return clear ? place : null;
    };
    for (let d = 0; d <= REACH; d++)
      for (const s of d ? [from + d * side, from - d * side] : [from]) {
        const place = free(s);
        if (!place) continue;
        settled.push({ road, side, s });
        return d ? place : q;
      }
    return null;
  });
}
/** Metres along a line to a place on its piece `i`. */
const placeOn = (p, i, at) => lengthOf(p.slice(0, i)) + gap(p[i - 1], at);
