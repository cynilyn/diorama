// A small island, whole, with a harbour and a lighthouse. Only its coast is told; the sea around it comes by itself.
import { coastOf, rectangle, toLine } from "#maker/geometry.mjs";
const coast = [[-150, -20], [-120, -95], [-40, -130], [50, -120], [130, -70], [150, 10], [110, 85], [40, 92], [-40, 92], [-100, 80]];
const inland = (q) => { const t = Math.min(1, toLine(coastOf(coast), q, true).d / 80); return t * t * (3 - 2 * t); };
const height = (q) => 1.2 + 10 * inland(q) + 14 * Math.exp(-(((q[0] - 50) / 60) ** 2) - ((q[1] + 50) / 60) ** 2) * inland(q);
export const plan = {
  id: "islet", title: "작은섬", size: 440, seed: 5, height, island: coast,
  zoneAt: ([x, z]) => (z > 45 ? "waterfront" : z > -25 ? "village" : x < -20 ? "farm" : "wood"),
  streets: [
    { kind: "tertiary", w: 8, p: [[-110, 58], [-40, 62], [40, 62], [105, 52]], straight: true },
    { kind: "minor", p: [[-115, 5], [0, 5], [115, 5]], straight: true },
    { kind: "minor", p: [[0, 62], [0, -40]], straight: true },
    { kind: "minor", p: [[-80, 60], [-80, 5]], straight: true }, { kind: "minor", p: [[70, 58], [70, 5]], straight: true },
  ],
  paths: [[[0, -40], [20, -60], [50, -55], [60, -70]]],
  tall: [["lighthouse", 66, -78, 0, 14]],
  quays: [[9, [[-40, 92], [40, 92]]]], piers: [[2.4, [[0, 92], [0, 124]]]],
  sites3d: [["항구", 0, 80, 1], ["등대", 60, -60, 1]],
};
