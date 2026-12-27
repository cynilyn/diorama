// Noeulpo, a harbour town that does not exist. This is its plan: the coast, the hill, the railway and
// the main streets are drawn by hand, and so are the places that everybody there knows. Lanes, lots
// and houses follow from the rules in maker/. No map was traced for it, so keep it that way: nothing
// here may come from the lines of a real place.
//
// Points are [x, z] in metres from the middle of the town, +x east, +z south, up to 300 each way.
import { curve, inside, rectangle, toLine } from "#maker/geometry.mjs";

const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
const ease = (n, from, to) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** The z of a line that runs from west to east, at x. */
const zOf = (p, x) => {
  const i = Math.max(1, p.findIndex((q) => q[0] >= x));
  const [a, b] = [p[i - 1], p[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
};

const coast = [[-300, 142], [-220, 147], [-140, 152], [-60, 156], [5, 157], [92, 154], [180, 144], [240, 130], [300, 120]],
  cross = [[-300, 21], [-200, 30], [-100, 35], [0, 35], [95, 34], [177, 27], [240, 18], [300, 6]],
  front = [[-300, -72], [-200, -61], [-100, -48], [0, -46], [78, -47], [106, -42], [120, -22], [121, 32]],
  rail = [[-300, -130], [-210, -120], [-130, -112], [-80, -110], [110, -110], [170, -113], [230, -120], [300, -132]];

// The sea goes on beyond the map, so that a breakwater knows which side is open.
const sea = [
  // The beach, and the mouth of the stream, which widens towards the sea.
  [-900, 206], ...curve([[-300, 206], [-262, 201], [-210, 199], [-170, 199], [-146, 196], [-133, 187], [-127.5, 174], [-118.5, 174], [-116, 186], [-110, 196], [-104, 202]], 5),
  [-101, 246], [-94, 252], [-87, 246], [-89, 202], [-85, 200], // the western jetty
  [-30, 200], [-30, 187], [112, 187], [112, 200], [205, 200], [205, 212], [236, 212], // quays
  [238, 236], [226, 246], [70, 248], [60, 257], [70, 267], [234, 266], [258, 246], [258, 212], [900, 212], // the breakwater
  [900, 1100], [-900, 1100],
];
// The brook goes into a culvert before the railway and comes out of it behind the first street, see
// `culvert` in models/landmarks.js.
const stream = [[-143.7, -40.2], [-143, -20], [-141, 20], [-137, 80], [-130, 140], [-123, 190], [-122, 204]],
  brook = [[-224, -300], [-206, -245], [-188, -195], [-172, -156], [-165.6, -127]];

const hillStreet = [[169, -180], [112, -187], [64, -180], [24, -167]],
  hillLoop = [[169, -180], [161, -224], [112, -241], [62, -229], [32, -200], [24, -167]];

/**
 * Level ground for the church, the temple and the pavilion: the middle, half of its width and depth, the
 * metres of the slope around it, and how much higher than the slope it lies.
 */
const terraces = [[114, -209, 11, 17, 9, 0], [-62, -193, 21, 13, 40, 6], [-104, -264, 8, 8, 14, 0]];

/** Metres above the sea, before the shore is cut. */
function height(q) {
  let h = slopes(q);
  for (const [x, z, wide, deep, fade, up] of terraces) {
    const off = Math.hypot(Math.max(0, Math.abs(q[0] - x) - wide), Math.max(0, Math.abs(q[1] - z) - deep));
    if (off < fade) h += (slopes([x, z]) + up - h) * (1 - ease(off, 0, fade));
  }
  return h;
}

function slopes([x, z]) {
  const north = zOf(rail, clamp(x, -300, 300)) - 30 - z; // of the railway
  let h = 2.6 + 3.9 * ease(z, 165, -50);
  if (north > 0) {
    const slope = ease(north, 0, 34);
    h += slope * (0.125 * north * ease(x, -50, 70) + 0.035 * north * (1 - ease(x, -240, -170)));
    h += 43 * ease(north, 0, 80) * Math.exp(-(((x + 100) / 96) ** 2) - ((z + 278) / 84) ** 2);
  }
  // Both streams lie in a bed, which ends where the culvert begins. The step is a whole triangle of the
  // ground (3.75 m) away from the tracks and the pavement, which would sag otherwise.
  const bed = toLine(stream, [x, z]).d;
  h -= Math.min(h, 2.5) * (1 - ease(bed, 3.6, 7.6)) * ease(toLine(front, [x, z]).d, 9, 11);
  h -= 1.5 * (1 - ease(toLine(brook, [x, z]).d, 2, 9)) * ease(toLine(rail, [x, z]).d, 9, 11.5);
  // Behind the quays the ground is level and low.
  if (x > -112) h -= 0.8 * ease(z, zOf(coast, x) + 7, zOf(coast, x) + 20);
  // The beach comes up slowly.
  if (x < -133 && z > 165) h = Math.min(h, 0.075 * toLine(sea, [x, z], true).d);
  return Math.max(0, h);
}

/** What the ground between the streets is for, by a point in its middle. */
function zoneAt([x, z]) {
  if (inside(sea, [x, z])) return null;
  if (z > zOf(coast, x)) return x < -128 ? "beach" : x < -86 ? "jetty" : x < 112 ? "waterfront" : x < 206 ? "seaside" : "works";
  if (z > zOf(cross, x)) return x < -139 ? "school" : x < 93 ? "old" : x < 178 ? "villa" : "estate";
  if (z > zOf(rail, x)) {
    if (x > 171) return "villa";
    if (x > 121 || (x > 108 && z < -45)) return "villa";
    if (z < zOf(front.slice(0, 5), Math.min(x, 78))) return Math.abs(x) < 108 ? "station" : "yard";
    return x < -142 ? "villa" : "centre";
  }
  if (x < -170) return "farm";
  if (x < 24) return "wood";
  return z < -178 && !inside([...hillStreet, ...[...hillLoop].reverse()], [x, z]) && x < 169 ? "wood" : "hill";
}

const house = (x, z, wide, deep, turn, h, type, more) => ({ p: rectangle(x, z, wide, deep, turn), h, type, ...more });

export const plan = {
  id: "noeulpo",
  title: "노을포",
  english: { "중앙시장": "Central market", "산사": "Mountain temple", "바닷가": "Beach" },
  metro: "#2f6f8f", // the colour of the railway
  size: 600,
  seed: 27,
  height,
  zoneAt,
  sea,
  shore: [...sea.slice(1, -3), [300, 212]],
  // Where the use of the ground changes without a street between.
  fences: [
    [[-110, -48], [-110, -111]], [[108, -41], [108, -110]], [[24, -167], [24, -110]],
    [[-140, 152], [-137, 200]], [[-86, 155], [-86, 200]], [[112, 153], [112, 187]], [[206, 139], [206, 212]],
    [[-165.6, -127], [-163, -114]], [[-143.7, -40.2], [-144.4, -55]], // over the culvert
    [[-135.5, 97], [-121, 96]],
  ],
  streams: [{ kind: "stream", p: stream, deep: 0 }, { kind: "stream", p: brook, deep: 0 }],
  // Two tracks beside each other.
  rail,
  stations: [{ name: "노을포", x: 0, z: -110 }],
  streets: [
    { name: "main", kind: "secondary", lanes: 4, w: 14, p: [[0, -46], [0, 35], [2, 95], [5, 157]] },
    { name: "cross", kind: "secondary", lanes: 4, w: 14, p: cross },
    { name: "coast", kind: "tertiary", lanes: 2, w: 9, p: coast },
    { name: "front", kind: "tertiary", lanes: 2, w: 9, p: front },
    { name: "under", kind: "tertiary", lanes: 2, w: 8, p: [[177, 27], [173, -30], [170, -101]], straight: true },
    { name: "out", kind: "tertiary", lanes: 2, w: 8, p: [[170, -127], [169, -180]], straight: true },
    { name: "east", kind: "tertiary", lanes: 2, w: 9, p: [[177, 27], [182, 85], [180, 144]] },
    { kind: "minor", p: [[95, 34], [93, 92], [92, 154]] },
    { kind: "minor", p: [[-91, -50], [-90, -8], [-92, 35]] },
    { kind: "minor", p: [[-121, 96], [-60, 93], [2, 95], [93, 92], [182, 85]] },
    { kind: "minor", p: hillStreet },
    { kind: "minor", p: hillLoop },
    { kind: "minor", p: [[169, -180], [228, -186], [300, -200]] },
    // Into the estate and around its garden, past all four towers.
    { kind: "service", w: 5.6, p: [[182, 85], [205, 80]], straight: true },
    { kind: "service", w: 5.6, p: [[205, 80], [205, 65], [208, 62], [283, 52.8], [287, 56], [287, 82], [284, 85.4], [209, 94.6], [205, 91.4], [205, 80]], straight: true },
    { kind: "minor", p: [[-300, -206], [-255, -197], [-214, -199]], blind: true },
  ],
  underpasses: [{ kind: "tertiary", w: 8, p: [[170, -101], [170, -127]], open: [true, true] }],
  paths: [
    // Up to the temple around its foot, and on to the pavilion along the western side: straight up would be too steep.
    [[24, -167], [2, -156], [-30, -152], [-62, -154], [-92, -163], [-101, -176], [-90, -182], [-73, -177], [-71, -188]],
    [[-72, -190], [-73.2, -199], [-79, -207], [-98, -208], [-120, -209], [-140, -222], [-146, -246], [-130, -264], [-113.5, -264]],
    [[-292, 154], [-220, 160], [-152, 165], [-139, 163]], // the promenade
    [[-121, 96], [-125, 104], [-120, 144]], [[-150, 40], [-147, 90], [-141, 142]], // along the stream
    [[-95, 163], [-95, 202], [-94, 246]], // out on the jetty
    [[248, 208], [248, 240], [232, 256], [66, 257]], // and on the breakwater
    [[145, 155], [144, 180], [168, 184], [200, 183]],
  ],
  // The places that are drawn by hand. Nothing else is built on `keep`.
  sites: [
    { keep: rectangle(0, -84, 214, 74), buildings: [] }, // the station and the square around it
    { keep: rectangle(114, -210, 26, 36), buildings: [] }, // the church, see models/landmarks.js
    { known: ["노을포항 수산시장", "market"], keep: rectangle(-57, 180, 58, 30), buildings: [house(-57, 181, 52, 19, 0, 9, 3)] },
    { known: ["중앙시장", "market"], keep: rectangle(-41, 64, 66, 27), buildings: [house(-41, 64, 58, 17, 0, 8, 3)] },
    { known: ["노을포병원", "hospital"], keep: rectangle(62, -7, 46, 38), buildings: [house(62, -10, 38, 20, 0, 31, 2)] },
    { known: ["동주민센터", "civic"], keep: rectangle(-58, -8, 50, 40), buildings: [house(-58, -13, 36, 17, 0, 17, 2)] },
    { known: ["노을포소방서", "fire"], keep: rectangle(-110.5, 10, 33, 32), buildings: [house(-110, 7, 26, 14, 0, 10, 2)] },
    { known: ["중앙주차타워", "parkingtower"], keep: rectangle(25, 10, 16, 32), buildings: [house(25, 9, 8, 16, 0, 30, 2)] },
    { known: ["노을탕", "bath"], keep: rectangle(48, 76, 26, 26), buildings: [house(48, 75, 17, 13, 0, 10, 2)] },
    { known: ["노을빌딩 신축", "construction"], keep: rectangle(146, -5, 36, 38), buildings: [house(146, -8, 30, 24, -4, 20, 2)] },
    { known: ["바다호텔", "hotel"], keep: rectangle(128, 178, 32, 32), buildings: [house(128, 174, 24, 15, -4, 37, 2)] },
    { known: ["산사", "hanok", "temple"], keep: rectangle(-62, -194, 58, 46), buildings: [
      house(-62, -204, 17, 10, 0, 7, 0), house(-80, -192, 8, 15, 0, 5, 0), house(-44, -192, 8, 13, 0, 5, 0), house(-61, -181, 11, 6, 0, 5, 0),
    ] },
    { known: ["노을포초등학교", "school"], keep: rectangle(-215, 92, 150, 104), buildings: [house(-214, 60, 86, 13, 4, 15, 2), house(-276, 104, 24, 36, 2, 9, 2)] },
    { keep: rectangle(240, 72, 120, 124), buildings: [
      house(214, 47, 50, 13, -7, 46, 1), house(271, 40, 46, 13, -7, 52, 1), house(215, 107.5, 50, 13, -7, 40, 1), house(271, 101, 46, 13, -7, 46, 1),
    ] }, // estate
    { keep: rectangle(202, -4, 38, 36), buildings: [] }, // petrol station
    { keep: rectangle(258, 174, 104, 84), buildings: [
      house(228, 160, 27, 18, -10, 9, 3), house(272, 150, 36, 21, -8, 11, 3), house(224, 183, 22, 12, 0, 6, 3), house(287, 190, 15, 26, 0, 8, 3),
    ] }, // boatyard and ice works
    { keep: rectangle(-255, -190, 90, 84), buildings: [
      ...[0, 1, 2, 3].map((i) => house(-282 + i * 11, -172, 7, 38, 6, 4, 3)), house(-228, -212, 12, 8, 10, 5, 0), house(-245, -214, 8, 9, 10, 4, 0),
    ] }, // farm
  ],
  // [x, z, sport or use, wide, deep, turn]
  pitches: [[168, 172, "basketball", 28, 15, -8], [-202, 107, "", 86, 50, 2]],
  playgrounds: [[248, 73.5], [150, 176]],
  parking: [rectangle(-79, -74, 40, 34, 0), rectangle(83, -74, 36, 34, 0)],
  areas: [
    { kind: "grass", ring: rectangle(-62, -192, 58, 40) }, { kind: "grass", ring: rectangle(-104, -264, 18, 18) },
  ],
  fuel: [[202, 0]],
  tall: [["lighthouse", -94, 245, 0, 12], ["lighthouse", 69, 257, 0, 14, "red"], ["mast", -84, -276, 0, 30], ["tank", 258, 192, 10, 9], ["tank", 270, 196, 8, 7]],
  // [metres that are paved, line along the edge of the water]
  quays: [
    [17, [[-85, 200], [-30, 200], [-30, 187], [112, 187], [112, 200], [205, 200], [205, 212], [216, 212]]],
    [17, [[258, 212], [300, 212]]], [7, [[-89, 204], [-87, 244]]],
  ],
  // Concrete beside them: around the slipway to the breakwater, and between the jetty and the fish market.
  aprons: [[[214, 193], [262, 193], [262, 212], [214, 212]], [[-102, 184], [-83, 182], [-83, 201], [-88, 206], [-101, 206]], [[214, 246.2], [226, 246], [238, 236], [237, 224], [246, 224], [246, 250], [214, 254]]],
  // Trees in rows, 7.5 m apart.
  rows: [
    [[-290, 162], [-222, 167], [-158, 169]], [[-262, 74], [-262, 134]], [[-258, 136.3], [-152, 142.9]],
  ],
  piers: [[3, [[-10, 187], [-10, 214]]], [3, [[28, 187], [28, 218]]], [3, [[66, 187], [66, 214]]]],
  stops: [[-26, 42], [-34, 28], [60, -38], [-60, 161], [150, 38], [-190, 37]],
  // The places that the menu leads to, and how much of the town a view of them shows (units of 150 m).
  sites3d: [
    ["노을포역", 0, -84, 0.9], ["중앙시장", -40, 70, 0.8], ["항구", 30, 185, 1.1], ["언덕마을", 100, -205, 1], ["산사", -62, -194, 0.7],
    ["노을포초등학교", -215, 88, 1.3], ["빨간 등대", 72, 250, 1.1], ["바닷가", -215, 185, 1],
  ],
};
