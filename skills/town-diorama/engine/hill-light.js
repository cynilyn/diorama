// How bright the trees on a hill are. A wood seen from above hides the ground that it stands on: the same
// crowns side by side look like a flat mat, however steep the hill is. So the trees on the side of the sun
// are lighter than those behind the crest, and those in a hollow darker, as painters do it.
const REACH = [14, 34], // metres from a tree to where the slope is measured, and to where a hollow is
  SIDE = 0.42, // how much a slope of 45 degrees gives or takes
  HOLLOW = 0.03, // and each metre that the ground lies below or above what is around it
  RANGE = [0.66, 1.2];
const SUN = [-0.81, 0.59]; // where the light of the day comes from, see stage.js

/** Tells how bright a tree at (x, z) is, 1 on level ground. `ground` is the height in units, and `vertical` how many of them are drawn for a metre of height. */
export const hillLight = (ground, { unit, vertical }) => (x, z) => {
  const [r, far] = REACH.map((m) => m / unit),
    [w, e, n, s] = [ground(x - r, z), ground(x + r, z), ground(x, z - r), ground(x, z + r)],
    [dx, dz] = [(e - w) / (2 * r * vertical * unit), (s - n) / (2 * r * vertical * unit)];
  if (Math.hypot(dx, dz) < 0.05) return 1;
  const around = (ground(x - far, z) + ground(x + far, z) + ground(x, z - far) + ground(x, z + far)) / 4,
    above = (ground(x, z) - around) / vertical;
  return Math.max(RANGE[0], Math.min(RANGE[1], 1 - SIDE * (dx * SUN[0] + dz * SUN[1]) + HOLLOW * Math.max(-8, Math.min(5, above))));
};
