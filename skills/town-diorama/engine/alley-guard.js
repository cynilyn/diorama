// Keeps the planting of alley-detail.js off the ground that the lots of lot-surface.js
// paint for cars and people: car parks, driveways and the entries of buildings.

import { boxOf, createIndex, meets } from "./block-paving.js";
import { plannedLots } from "./lot-surface.js";

const CLEAR = 0.3; // metres between a planted plot and such ground
const indexes = new WeakMap(); // by plan, made once for all chunks of a map

function indexOf(lots) {
  let index = indexes.get(lots);
  if (index) return index;
  index = createIndex();
  const add = (p) => {
    const box = boxOf(p);
    index.add(box, { p, box });
  };
  for (const { pad, paving } of lots) {
    if (pad) add(pad.outline);
    paving?.drives.forEach(add);
    paving?.entries.forEach(add);
  }
  indexes.set(lots, index);
  return index;
}

/**
 * Whether a turned plot { x, z, c, s, a, b } in map units touches a car park, driveway or
 * entry. The plan is that of paintLots(); a map that was never painted shows no such
 * ground, so nothing is in the way there.
 */
export function onLotWays(map, { x, z, c, s, a, b }, unit) {
  const lots = plannedLots(map);
  if (!lots) return false;
  const clear = CLEAR / unit;
  const at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
  const plot = [at(-a, -b), at(a, -b), at(a, b), at(-a, b)];
  const box = boxOf(plot, clear),
    [x0, x1, z0, z1] = box;
  for (const { p, box: o } of indexOf(lots).near(box))
    if (o[0] <= x1 && o[1] >= x0 && o[2] <= z1 && o[3] >= z0 && meets(plot, p, clear)) return true;
  return false;
}
