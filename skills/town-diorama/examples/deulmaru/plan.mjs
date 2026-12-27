// Deulmaru, a small market town between fields that does not exist: no sea, no railway and nothing
// modelled by hand. A short plan to begin another one from.
//
// Points are [x, z] in metres from the middle of the town, +x east, +z south, up to 200 each way.
import { rectangle } from "#maker/geometry.mjs";

const ease = (n, from, to) => {
  const t = Math.max(0, Math.min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const main = [[-200, 34], [-110, 26], [-20, 22], [80, 26], [200, 12]],
  creek = [[-150, -200], [-128, -120], [-122, -40], [-126, 40], [-112, 120], [-118, 200]];

/** Metres above the lowest ground. The town lies level, and a hill rises behind it. */
function height([x, z]) {
  const hill = 34 * Math.exp(-(((x - 60) / 110) ** 2) - ((z + 215) / 72) ** 2) * ease(-z, 78, 130);
  return 4 + 0.008 * -z + hill;
}

/** What the ground between the streets is for, by a point in its middle. */
function zoneAt([x, z]) {
  if (x < -122) return "farm";
  if (z < -86) return "wood";
  if (z > 118) return "farm";
  if (z < 24) return x < -20 ? "old" : x < 84 ? "centre" : "villa";
  return x < -20 ? "school" : "villa";
}

export const plan = {
  id: "deulmaru",
  title: "들마루",
  english: { "뒷산": "Hill behind the town" },
  size: 400,
  seed: 4,
  height,
  zoneAt,
  streams: [{ kind: "stream", p: creek }],
  streets: [
    { kind: "secondary", lanes: 4, w: 14, p: main },
    { kind: "tertiary", lanes: 2, w: 9, p: [[-20, 22], [-24, -40], [-20, -86]] },
    { kind: "tertiary", lanes: 2, w: 9, p: [[80, 26], [84, 80], [78, 120], [86, 200]] },
    { kind: "minor", p: [[-200, -66], [-110, -78], [-20, -86], [84, -84], [200, -92]] },
    { kind: "minor", p: [[84, -84], [86, -30], [80, 26]] },
    { kind: "minor", p: [[-200, 126], [-112, 120], [-20, 116], [78, 120], [200, 112]] },
    { kind: "minor", p: [[-20, 22], [-18, 70], [-20, 116]] },
  ],
  paths: [[[20, -86], [34, -112], [18, -136], [42, -156], [66, -164]]],
  // Nothing else is built on the `keep` of a place.
  sites: [
    { known: ["들마루시장", "market"], keep: rectangle(-62, -8, 54, 30, 2), buildings: [{ p: rectangle(-62, -8, 48, 17, 2), h: 8, type: 3 }] },
    { known: ["읍사무소", "civic"], keep: rectangle(28, -58, 54, 40), buildings: [{ p: rectangle(28, -62, 34, 16), h: 14, type: 2 }] },
    { known: ["들마루소방서", "fire"], keep: rectangle(56, 0, 31, 30), buildings: [{ p: rectangle(56, -4, 26, 14), h: 10, type: 2 }] },
    { known: ["들마루교회", "church"], keep: rectangle(16, 92, 28, 40), buildings: [{ p: rectangle(16, 92, 13, 24), h: 8, type: 2 }] },
    { known: ["들마루초등학교", "school"], keep: rectangle(-68, 72, 84, 78), buildings: [{ p: rectangle(-68, 48, 66, 12), h: 15, type: 2 }] },
    { keep: rectangle(172, 42, 38, 36), buildings: [] }, // the petrol station
  ],
  pitches: [[-68, 86, "", 62, 40, 0]],
  playgrounds: [[60, 104]],
  parking: [rectangle(28, -38, 40, 16)],
  fuel: [[172, 42]],
  stops: [[-40, 32], [40, 14]],
  sites3d: [["들마루시장", -62, -8, 0.8], ["읍사무소", 28, -56, 0.8], ["소방서", 56, 6, 0.6], ["교회", 16, 96, 0.6], ["초등학교", -68, 74, 1], ["뒷산", 60, -150, 1]],
};
