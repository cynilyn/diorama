// The lie of the land of Fellenbruck. Points are [x, z] in metres.

const ease = (n, from, to) => {
  const t = Math.max(0, Math.min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
export const tower = [-46, -174],
  mill = [-236, -40];
/** The way up to the tower. It climbs through the vineyard, goes along above it and down a little to the east, and comes back up along the ridge. */
export const climb = [[-44, -112], [-72, -126], [-92, -142], [-72, -150], [-48, -149], [-28, -150], [-8, -150], [14, -155], [21, -159], [14, -163], [-6, -162], [-26, -157], [-40, -155.4], [-45.6, -156.8], [-46.2, -158.8]];
/** The sunny side of the hill: vines below the way, and the clearing in the wood with them and the meadow of the old castle. */
export const vineyard = [[-88, -146], [-90, -141], [-68, -121], [-52, -118], [2, -121], [30, -132], [26, -153], [-20, -152], [-70, -153]],
  // From one place at the street to another, so that it parts the wood.
  glade = [[-103, -88], [-114, -112], [-112, -136], [-104, -150], [-88, -164], [-82, -192], [-50, -204], [-12, -199], [10, -178], [36, -160], [44, -126]];

/** Metres above the sea. The town lies level, and a hill rises behind it with a shoulder for the tower. */
export function height([x, z]) {
  const hill = 34 * Math.exp(-(((x + 60) / 120) ** 2) - ((z + 205) / 70) ** 2) * ease(-z, 112, 190),
    open = 7 - 0.02 * Math.max(0, Math.min(64, z - 30)) + hill,
    knoll = 7 * Math.exp(-(((x - mill[0]) / 52) ** 2) - ((z - mill[1]) / 46) ** 2),
    flat = ease(Math.hypot(x - tower[0], z - tower[1]), 18, 38),
    level = ease(Math.hypot(x - mill[0], z - mill[1]), 9, 26);
  return flat < 1 ? open * flat + (1 - flat) * 24 : open + (level < 1 ? knoll * level + (1 - level) * 6.4 : knoll);
}
