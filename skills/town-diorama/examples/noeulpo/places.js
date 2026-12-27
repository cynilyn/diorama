// What was modelled by hand for this town, which does not exist. Everything else in it comes from
// plan.mjs, where the same places are kept free.
import { beach, church, culvert, pagoda, pavilion, slipway } from "./models/landmarks.js";

export * from "#engine/blank/places.js";

/** Metres from the middle of the town. */
const parasols = [-50, -39, -29, -18, 14, 25, 35, 47].flatMap((x, i) => [[x, -3 + (i % 3)], [x + 5, 3.4 - (i % 2)]]);

export const sites = [
  church([114, -210]),
  pagoda([-62, -192]),
  pavilion([-104, -264], "hill-pavilion", 9.5, { yard: 3, way: -Math.PI / 2 }),
  pavilion([150, 191], "sea-pavilion", 6, { sides: 6 }),
  slipway([225, 212]),
  culvert([-165.6, -127], "brook-culvert", -1, { wide: 3.6, high: 1.5, cut: 9, out: 4, back: 6.6, turn: -0.1, hole: 5.8 }),
  // It ends at the back of the pavement, 2.5 m from the kerb.
  culvert([-143.8, -44], "stream-culvert", 1, { wide: 6.4, high: 2.5, cut: 9.4, out: 5, back: 7.45, turn: -0.14, seats: true }),
  beach([-212, 183], parasols),
];
