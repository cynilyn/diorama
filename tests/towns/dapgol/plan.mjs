import { curve, rectangle, toLine } from "#maker/geometry.mjs";
// 답골: a hamlet among rice fields, which none of the examples has. Farmhouses along lanes, the hall of the village, a
// temple in the wood, greenhouses and a stream. Only tests look at it.
const stream = [[-60, -200], [-46, -120], [-64, -40], [-50, 40], [-70, 120], [-58, 200]],
  water = curve(stream);
const ease = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

export const plan = {
  id: "dapgol", title: "답골", size: 400, seed: 21,
  height: ([x, z]) => 3 + 16 * ease((-90 - z) / 100) + 3 * ease((x - 60) / 140),
  zoneAt: ([x, z]) => {
    if (z < -118) return "wood";
    if (x > -40 && x < 112 && z > -100 && z < 78) return "hamlet";
    if (x < -84 && z > -70 && z < 30) return "hamlet";
    return "farm";
  },
  streams: [{ kind: "stream", p: stream }],
  ponds: [{ p: [[60, 118], [120, 112], [168, 126], [172, 164], [120, 176], [66, 166]], name: "답골저수지" }],
  streets: [
    { kind: "tertiary", lanes: 2, p: [[-200, 92], [-60, 84], [80, 92], [200, 84]] },
    { kind: "service", w: 5, p: [[20, 88], [14, 20], [24, -50], [16, -104]] },
    { kind: "service", w: 5, p: [[-150, 90], [-146, 20], [-150, -76]] },
    { kind: "service", w: 5, p: [[-146, -20], [-60, -14], [16, -10], [116, -16]] },
  ],
  piers: [[1.6, [[84, 172], [86, 152]]], [1.6, [[104, 176], [106, 154]]], [1.6, [[126, 176], [128, 156]]]],
  paths: [[[16, -104], [24, -126], [20, -150]]],
  sites: [
    { known: ["답골 마을회관", "hall"], keep: rectangle(44, 70, 30, 22), buildings: [{ p: rectangle(44, 67, 16, 9), h: 4, type: 2 }] },
    { known: ["답골 암자", "hanok"], keep: rectangle(24, -172, 46, 40), buildings: [{ p: rectangle(24, -180, 15, 9), h: 5, type: 0 }] },
    { keep: rectangle(-120, 140, 60, 50), buildings: [-22, -11, 0, 11, 22].map((x) => ({ p: rectangle(-120 + x, 140, 7, 40), h: 3.4, type: 3 })) },
  ],
  sites3d: [["답골", 40, -10, 1], ["마을회관", 44, 70, 0.4], ["비닐하우스", -120, 140, 0.6]],
};
