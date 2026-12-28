// Muehlau, a village that does not exist: rows of brick for the workers of a mill, a canal with sloops, and tulips.
// The mill lies among fields that no street parts from it.
import { rectangle } from "#maker/geometry.mjs";

const mill = rectangle(-60, 150, 60, 34, 0);
export const plan = {
  id: "muehlau", title: "뮐라우", english: { "뮐라우": "Mühlau" }, theme: "european", size: 440, seed: 7, poles: false,
  height: ([x, z]) => 4 + 0.06 * Math.max(0, -40 - z) * Math.min(1, Math.max(0, (60 - x) / 25)), // the rows in the north climb in steps, and the canal is level
  zoneAt: ([x, z]) => (Math.abs(x + 60) < 30 && Math.abs(z - 150) < 17 ? "works" : z > -96 && z < 60 && x < 40 && x > -140 ? "terrace" : "farm"),
  streams: [{ kind: "river", w: 14, deep: 2, straight: true, p: [[90, -220], [90, 220]] }],
  streets: [
    { kind: "tertiary", lanes: 2, straight: true, p: [[-220, 60], [220, 60]] },
    { kind: "minor", straight: true, p: [[-140, 60], [-140, -96], [40, -96], [40, 60]] },
    { kind: "minor", straight: true, p: [[-140, -18], [40, -18]] },
    { kind: "minor", straight: true, p: [[-50, -96], [-50, 60]] },
    { kind: "minor", straight: true, p: [[72, -200], [72, 60]] },
  ],
  quays: [[5, [[81, -180], [81, 40]]], [5, [[99, 40], [99, -180]]]],
  piers: [-150, -120, -90, -60, -30, 0].map((z) => [2, [[82.4, z], [89, z]]]),
  sites: [{ keep: mill, buildings: [{ p: rectangle(-66, 150, 42, 15, 0), h: 11, type: 3 }] }],
  tall: [["chimney", -38, 158, 0, 30]],
  landmarks: [{ kind: "tulips", x: 150, z: 110 }, { kind: "tulips", x: 150, z: 160 }, { kind: "windmill", x: 160, z: 0 },
    { kind: "cargo", look: "goods", x: 0, z: 150 }, { kind: "cargo", look: "harbour", x: 122, z: -60, turn: 90 }],
};
