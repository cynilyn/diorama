// The plants, people and cars of a model. A model only says where they are: region.js adds
// them to those of its own streets, so that a tree on a station plaza is the same kind of
// tree as the one across the road, with the same levels of detail and no draw call more.
import * as T from "three";
import { BACK } from "./neighborhood-life.js";

const METRES = 150; // per unit

/** Radius of a crown in metres for a tree of `height` metres. */
export const crown = (height) => height * 0.46;

/** A fixed number from 0 to 1 for a place on the map. */
function chance(x, z, n = 0) {
  const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

const none = () => ({ trees: [], shrubs: [], people: [], cars: [] });
/** Several lists of what lives in models as one. */
export const together = (lists) =>
  lists.reduce((all, list) => {
    for (const key in all) all[key].push(...list[key]);
    return all;
  }, none());

// Clipped greens, without a bloom: a model has colors enough of its own.
const GREENS = ["#4b7a3a", "#5d8a40", "#3d6b3a"].map((hex) => new T.Color(hex));

/**
 * What stands at [x, y, z] in map units, in the lists that region.js draws. `stand` is a
 * number from 0 to 1 that the trees of one place share, so that they are of one species.
 */
export function settle() {
  const list = none();
  return {
    list,
    tree(x, y, z, r, stand) {
      list.trees.push([x, z, r / METRES, chance(x, z), stand, y]);
    },
    /** `color` is that of a quiet bloom. Without it the shrub is green. */
    shrub(x, y, z, r, tall = 1, color) {
      const own = chance(x, z),
        leaf = color ? new T.Color(color) : GREENS[Math.floor(own * GREENS.length)];
      list.shrubs.push([x, y, z, r / METRES, leaf, own * 2 * Math.PI, tall * (0.9 + 0.2 * chance(z, x))]);
    },
    person(x, y, z, turn, size = 1) {
      const look = chance(x, z, 3);
      list.people.push({ x, z, y, ux: Math.sin(turn), uz: Math.cos(turn), walking: false, look, size });
    },
    /** Somebody on a chair or bench whose seat is 0.45 m above y, with the middle of the seat at x, z. */
    seated(x, y, z, turn) {
      const [ux, uz] = [Math.sin(turn), Math.cos(turn)];
      list.people.push({ x: x - (ux * BACK) / METRES, z: z - (uz * BACK) / METRES, y, ux, uz, look: chance(x, z, 3), sits: true });
    },
    car(x, y, z, turn, size = 1) {
      const look = chance(x, z, 5);
      list.cars.push({ x, z, y, ux: Math.sin(turn), uz: Math.cos(turn), rise: 0, lean: 0, size, look });
    },
  };
}
