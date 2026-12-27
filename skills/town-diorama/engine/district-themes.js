import { themes } from "#town/places.js";

// The character of each district on the regional map: which colours and shops suit a
// place. Coordinates are those of region.json: +x east, +z south, one unit = 150 m.
//
// Shops: 0 cafe, 1 convenience, 2 bakery, 3 pizza, 4 garden cafe, 5 showroom,
// 6 hotel, 7 ice cream, 8 florist, 9 books. The preferred ones come first.
const theme = (id, accent, trim, shops) =>
  Object.freeze({ id, accent, trim, shops: Object.freeze(shops) });

export const districtThemes = Object.freeze({
  station: theme("station", 0x27b4cf, 0xe3f5f7, [5, 6, 0, 1]),
  lake: theme("lake", 0xf2a7b8, 0xbfe6e4, [7, 4, 0, 2]),
  central: theme("central", 0xe57fa4, 0xf6efd9, [8, 4, 2, 9]),
  roadside: theme("roadside", 0xf0592f, 0xffd45c, [3, 7, 1, 0]),
  nightmarket: theme("nightmarket", 0xd8383f, 0xffbd59, [3, 1, 2, 7]),
  campus: theme("campus", 0x2f6fd0, 0xdbe6ef, [5, 9, 0, 1]),
  market: theme("market", 0xa8482f, 0xe9d3a4, [2, 1, 8, 9]),
  local: theme("local", 0x6f9a68, 0xf3ead2, [1, 0, 2, 9]),
});

// `themes` holds the centre and the reach of each district, in units. A place between two of
// them belongs to the one it lies deeper in; beyond all it is an ordinary neighbourhood.

/** The theme { id, accent, trim, shops } of a point. Shared and frozen. */
export function themeAt(x, z) {
  let id = "local",
    least = 1;
  for (const [name, cx, cz, reach] of themes) {
    const depth = Math.hypot(x - cx, z - cz) / reach;
    if (depth >= least) continue;
    least = depth;
    id = name;
  }
  return districtThemes[id];
}
