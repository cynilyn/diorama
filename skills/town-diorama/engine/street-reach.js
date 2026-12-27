// Which buildings a street serves. One that stands alone in the grass gets neither shop
// fronts nor paving, as a short walk there would lead nowhere.

import { boxOf, createIndex, gap } from "./block-paving.js";

/** Metres to the asphalt within which a shop front still belongs to a street. */
export const SHOP_REACH = 25;
/** The same for the paving of a lot; ways of block-paving.js are at most this long. */
export const LOT_REACH = 38;

// Nobody walks from these to a door.
const closed = new Set(["path", "rail", "runway", "motorway"]);

/**
 * Index the streets on the ground. The result tells whether an outline (or a wall of two
 * points, in map units) comes within `reach` metres of one. A map without any street
 * says nothing about access, so everything counts as served there.
 */
export function createStreetReach(roads, unit, reach) {
  const streets = createIndex();
  let known = false;
  for (const { p, w, kind, bridge } of roads) {
    if (bridge || closed.has(kind)) continue;
    for (let i = 1; i < p.length; i++) {
      const near = (w / 2 + reach) / unit;
      streets.add(boxOf([p[i - 1], p[i]], near), { a: p[i - 1], b: p[i], near });
      known = true;
    }
  }
  return (outline) => {
    if (!known) return true;
    for (const { a, b, near } of streets.near(boxOf(outline)))
      if (outline.some((q, i) => gap(q, outline[(i + 1) % outline.length], a, b) <= near)) return true;
    return false;
  };
}
