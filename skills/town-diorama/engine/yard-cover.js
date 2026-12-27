// What the ground of the yards between buildings looks like, for planting: lot-surface.js and
// block-ground.js paint them into a small canvas, which is read back once for each chunk.
// Only ground that these infer around the buildings counts. All that nothing paints stays free.

import { boxOf, createIndex, gap, inside } from "./block-paving.js";

/** What a pixel holds. */
export const NONE = 0,
  LAWN = 1,
  PAVED = 2;
/** A tone that is neither. */
export const BARE = "#888888";

/**
 * Ground with a use of its own, such as car parks, from a list of
 * `rings`. Returns `kept(x, z, r)`, true within `r` of any of it.
 */
export function createKeptGround(surfaces) {
  const index = createIndex();
  for (const rings of surfaces) index.add(boxOf(rings[0]), rings);
  return (x, z, r = 0) => {
    const at = [x, z];
    for (const rings of index.near([x - r, x + r, z - r, z + r])) {
      if (inside(rings, at)) return true;
      if (r > 0 && rings.some((p) => p.some((a, i) => gap(at, at, a, p[(i + 1) % p.length]) < r))) return true;
    }
    return false;
  };
}

/**
 * Tell lawns and planting beds from stone paving by their tone. The grey of car parks and the
 * brick of the walks to the doors are neither, so that beds line the walks.
 */
export function groundOf(r, g, b, a) {
  if (a < 200) return NONE;
  if (g > r + 6 && g > b + 24) return LAWN;
  return r > b + 8 && r < b + 40 && r >= g ? PAVED : NONE;
}

/**
 * `lots(ctx, rect)` paints the yards on a context scaled to map units. `context(w, h, options)` returns that of a new canvas with
 * `density` pixels a unit. `cut(ctx, rect)` paints what stands on the yards or runs through
 * them, in the gray that is neither lawn nor paving. Returns `yards(rect)`, which gives
 * `at(x, z)` with the codes above, and the grid it reads as `at.codes`.
 */
export function createYardCover({ context, lots, cut = () => {}, density = 30 }) {
  let ctx;
  return (rect) => {
    const [x0, z0, w, d] = rect,
      wide = Math.round(w * density),
      deep = Math.round(d * density);
    ctx ??= context(wide, deep, { willReadFrequently: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, wide, deep);
    ctx.setTransform(density, 0, 0, density, -x0 * density, -z0 * density);
    lots(ctx, rect);
    cut(ctx, rect);
    const { data } = ctx.getImageData(0, 0, wide, deep),
      codes = new Uint8Array(wide * deep);
    for (let i = 0; i < codes.length; i++)
      codes[i] = groundOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]);
    const at = (x, z) => {
      const i = Math.floor((x - x0) * density),
        j = Math.floor((z - z0) * density);
      return i < 0 || j < 0 || i >= wide || j >= deep ? NONE : codes[j * wide + i];
    };
    return Object.assign(at, { codes, wide, deep, density, rect });
  };
}
