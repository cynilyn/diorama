import { rectangle } from "../geometry.mjs";
import * as korea from "./korea-catalogue.mjs";

// A lot represents a run of attached shop-houses. The facade splits it into
// individual businesses; only the rear court and the cross streets break the run.
const row = (area, wide, deep, lanes, heights, towers = 0) => ({
  area, lots: { wide, deep }, lanes, bare: 0,
  house(rand, major) {
    const tower = rand() < towers * (major ? 1.5 : 0.6);
    return {
      sizes: tower ? [[12, 19], [12, 21]] : [[8, wide * 1.5], [7, deep]],
      front: tower ? 1.2 : 0.4, side: 0.37,
      h: heights[Math.floor(rand() * heights.length)],
      type: major || area === "commercial" || rand() < 0.55 ? 2 : 0,
      tower: tower ? 54 + 3 * Math.floor(rand() * 14) : 0,
    };
  },
});

export const zones = {
  ...korea.zones,
  centre: row("commercial", 27, 20, { size: 4000, wide: 7200, bend: 0.35 }, [17, 20, 23, 23, 26, 29, 35], 0.14),
  old: row("residential", 20, 16, { size: 2700, wide: 5300, bend: 0.6 }, [11, 14, 17, 20, 23]),
  villa: row("residential", 24, 19, { size: 3500, wide: 6300, bend: 0.5 }, [17, 20, 26, 29], 0.15),
  hill: row("residential", 16, 13, { size: 1900, wide: 3700, bend: 3 }, [11, 14, 17, 23]),
  waterfront: row("commercial", 23, 22, undefined, [14, 17, 20, 23], 0.21),
};
export const poled = new Set(["yard", "farm"]);

// A long, two-storey retail base with room for three residential cores above.
// Ignore irregular sites: the gardens and court need the entire rectangle.
export function estatePodium({ p, h, type }, unit = 1) {
  if (type !== 2 || h !== 10 || p.length !== 4) return false;
  const [width, depth] = [0, 1].map(i => {
    const values = p.map(q => q[i]);
    return (Math.max(...values) - Math.min(...values)) * unit;
  });
  return width >= 103.9 && width <= 116.1 && depth >= 45.9 && depth <= 54.1 &&
    p.every(([x, z], i) => x === p[(i + 1) % 4][0] || z === p[(i + 1) % 4][1]);
}

/** The estate and the two landings reserve their entire footprints before subdivision. */
export function estateSite(x, z) {
  return { estate: true, keep: rectangle(x, z, 126, 66),
    buildings: [{ p: rectangle(x, z, 108, 48), h: 10, type: 2 }] };
}
export function bridgeLandings(x, z) {
  return [-1, 1].map(side => ({ keep: rectangle(x, z + side * 20, 18, 23) }));
}
