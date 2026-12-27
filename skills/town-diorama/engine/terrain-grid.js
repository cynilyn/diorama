// The triangles of the terrain, for all that lies flat on it: paint, pavements and the paving of a walk.
// Small towns have a finer terrain than large ones, so nobody may take its spacing for granted.
import data from "#town/region.json";

/** Units between the vertices of the terrain, and where the first one is. */
export const GRID = data.terrain.spacing,
  ORIGIN = [data.bounds[0], data.bounds[2]];

/** The edges of the triangles: each of these is a whole number there. */
export const edges = [
  ([x]) => (x - ORIGIN[0]) / GRID,
  ([, z]) => (z - ORIGIN[1]) / GRID,
  ([x, z]) => (x - ORIGIN[0] + z - ORIGIN[1]) / GRID,
];
