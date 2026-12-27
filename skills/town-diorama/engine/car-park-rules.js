// What a car park that no map shows has to answer before it is drawn: what it keeps off, how a
// car gets there, and why it is there at all. Shared by the lots of lot-surface.js and the
// yards of works-yard.js, so that both keep off the same things. Points in map units, lengths
// in metres.

import { boxOf, createIndex, gap, inside, meets } from "./block-paving.js";

/** What `parking` of a building may say: its cars stand inside, or some of them outside. */
export const PARKS_INSIDE = 1,
  PARKS_OUTSIDE = 2;

/** Metres to the blocks that tell for a block without a record, as an estate shares its cars. */
const NEIGHBOURS = 120;

/** Apartment blocks, whose cars are below them unless the map says otherwise. */
export const isHome = ({ type, h }) => type === 1 || (type === 0 && h >= 36);

/** The last one for each list of roads, held weakly: all plans of a map are made in one go. */
const made = new WeakMap();
/**
 * Tells what a car park or the way to it may not lie on. The result takes an outline and how
 * far it stays from a `wall`, and from the edge of a `way`: any road, path, track or stream.
 * `parks` are car parks that the map tells of itself, see aisle-parks.js. They count as walls.
 */
export function createKeepOff({ roads, streams, buildings, parks = [] }, unit) {
  const last = made.get(roads)?.deref();
  let off = last;
  if (!last || last.streams !== streams || last.buildings !== buildings || last.unit !== unit) {
    off = Object.assign(keepOff({ roads, streams, buildings }, unit), { streams, buildings, unit });
    made.set(roads, new WeakRef(off));
  }
  if (!parks.length) return off;
  const others = createIndex();
  for (const { ground } of parks) for (const p of ground) others.add(boxOf(p), p);
  return (outline, { wall = 0.5, way } = {}) =>
    [...others.near(boxOf(outline, wall / unit))].some((p) => meets(outline, p, wall / unit)) || off(outline, { wall, way });
}
function keepOff({ roads, streams = [], buildings }, unit) {
  const walls = createIndex(),
    ways = createIndex();
  for (const { p } of buildings) walls.add(boxOf(p), p);
  for (const { p, w } of [...roads, ...streams])
    for (let i = 1; i < p.length; i++) {
      if (p[i][0] === p[i - 1][0] && p[i][1] === p[i - 1][1]) continue;
      ways.add(boxOf([p[i - 1], p[i]], w / 2 / unit), { a: p[i - 1], b: p[i], w });
    }
  return (outline, { wall = 0.5, way = 1 } = {}) => {
    for (const p of walls.near(boxOf(outline, wall / unit))) if (meets(outline, p, wall / unit)) return true;
    for (const { a, b, w } of ways.near(boxOf(outline, way / unit))) {
      const clear = (w / 2 + way) / unit;
      if (inside([outline], a) || outline.some((q, i) => gap(q, outline[(i + 1) % outline.length], a, b) < clear))
        return true;
    }
    return false;
  };
}

/**
 * Tells which of `buildings` may have a car park beside them. What `parking` of the building
 * says comes first. An apartment block without a record goes by the nearest one that has it,
 * and has none if there is no such block either. All others may have one.
 */
export function createParkingEvidence(buildings, unit) {
  const reach = NEIGHBOURS / unit,
    known = createIndex();
  for (const b of buildings)
    if (isHome(b) && b.parking) known.add(boxOf(b.p, reach), b);
  return (b) => {
    if (b.parking) return b.parking === PARKS_OUTSIDE;
    if (!isHome(b)) return true;
    let best = null,
      least = reach;
    for (const o of known.near(boxOf([b.p[0]])))
      for (const q of o.p) {
        const d = Math.hypot(q[0] - b.p[0][0], q[1] - b.p[0][1]);
        if (d < least) [least, best] = [d, o];
      }
    return best !== null && best.parking !== PARKS_INSIDE;
  };
}
