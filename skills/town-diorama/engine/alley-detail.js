import { Color } from "three";

// Quiet planting beside ordinary homes: a clipped hedge along a paved strip on the garden
// side of apartments, and potted plants beside low houses on mapped residential land.
// neighborhood.js finds the free ground and draws this with its pen, in metres, so it
// joins the chunk's own mesh.

/** Most places per chunk, the homes looked at for them, and triangles of one place. */
export const ALLEY_BUDGET = {
  desktop: { places: 10, homes: 160, triangles: 80 },
  compact: { places: 4, homes: 60, triangles: 30 },
};
/**
 * Triangles gained at most, as a share of those the batch holds at that time. Streets,
 * facades and plants multiply these later, so the finished mesh gains less than 2 %.
 */
export const ALLEY_SHARE = 0.05;
/** Metres kept free beside the verge of a street, and around the lot of a regional model. */
export const ALLEY_CLEAR = { margin: 1, models: 16 };

const TOWER = 18; // metres; lower homes have an alley rather than a garden
const OFF = 2.1; // metres from the wall, where the guard of neighborhood.js lets go
const [joint, leaf, crown, tub, dark, glow] = [
  "#b9ae98","#55804f", "#7aa566", "#9a5a45", "#4a5350", "#ffdc9a",
].map((c) => new Color(c));
const LIT = -3; // code of the `facade` attribute, see region.js

/**
 * What suits a building, or null where its use is not known. `residential` tells whether
 * it stands on mapped residential land. Shops keep their forecourts, and homes on columns the way of their cars.
 */
export function alleyKind({ type, h, shop, stilts }, residential) {
  if (type === 1 && h >= TOWER) return "hedge";
  if (!residential || h >= TOWER || stilts) return null;
  return type === 1 || (type === 0 && shop === false) ? "pots" : null;
}

/**
 * Places to try along the walls of a building in its turned rectangle `frame`, the best
 * first: { x, z, c, s, length, width }, where v points away from the wall.
 */
export function* alleyPlaces(kind, { x, z, c, s, a, b }, unit) {
  // The long side of the balconies: region-facades.js puts entrances on the other one.
  const garden = c - 0.35 * s >= 0 ? 1 : -1,
    width = kind === "hedge" ? 2.4 : 1.4,
    sizes = kind === "hedge" ? [16, 10] : [6, 4];
  const walls = [[garden, c, s, a, b]];
  if (kind === "pots") walls.push([1, -s, c, b, a], [-1, -s, c, b, a]);
  for (const [side, p, q, half, deep] of walls)
    for (const length of sizes) {
      if (length > 2 * half * unit) continue;
      const room = half - length / 2 / unit,
        out = side * (deep + (OFF + width / 2) / unit);
      for (const along of kind === "hedge" ? [0, -0.8, 0.8] : [0]) {
        const u = along * room;
        yield {
          x: x + u * p - out * q, z: z + u * q + out * p,
          c: p * side, s: q * side, length, width,
        };
      }
    }
}

const strip = (u, wide, deep) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [u + (i * wide) / 2, (j * deep) / 2]);

/** Draws one place on its paving with the pen of neighborhood.js. `n` is from 0 to 1. */
export function drawAlley(p, { kind, length, width }, n, compact) {
  if (!compact)
    for (let u = 2 - length / 2; u < length / 2 - 1; u += 2.8) p.flat(strip(u, 0.14, width), 0.02, joint);
  if (kind === "hedge") {
    // Two lengths with a way through between them.
    const long = length / 2 - 1.1;
    for (const side of [-1, 1])
      p.box(side * (0.9 + long / 2), 0.65, long, 0.8, 0, 0.85 + 0.25 * n, leaf, crown);
    if (compact) return;
    p.box(-0.5, 0.65, 0.16, 0.16, 0, 0.7, dark);
    p.box(-0.5, 0.65, 0.26, 0.26, 0.7, 0.9, glow, dark, LIT);
    return;
  }
  // Tubs of different sizes stand along the wall; phones show one trough.
  if (compact) {
    p.box(0, -0.3, length * 0.55, 0.55, 0, 0.4, tub);
    p.box(0, -0.3, length * 0.5, 0.45, 0.4, 0.85, leaf, crown);
    return;
  }
  const tubs = n < 0.5 ? 2 : 3;
  for (let i = 0; i < tubs; i++) {
    const size = 0.5 + 0.25 * ((n * 7 + i * 0.41) % 1),
      u = (i - (tubs - 1) / 2) * 1.2 + (n - 0.5) * 0.4;
    p.box(u, -0.25, size, size, 0, 0.42, tub);
    p.box(u, -0.25, size * 0.85, size * 0.85, 0.42, 0.7 + size * 0.6, leaf, crown);
  }
}
