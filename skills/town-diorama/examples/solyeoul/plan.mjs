// Solyeoul, a mountain town that does not exist. A river comes out of a valley, passes below the
// railway and bends around the town. Houses lie on the slope behind the station, and the market opens
// every fifth day.
//
// Points are [x, z] in metres from the middle of the town, +x east, +z south, up to 300 each way.
import { curve, inside, rectangle, toLine } from "#maker/geometry.mjs";

const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
const ease = (n, from, to) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** z of a line that runs from west to east, at x. */
const zOf = (p, x) => {
  const i = Math.max(1, p.findIndex((q) => q[0] >= x)),
    [a, b] = [p[i - 1], p[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
};

const river = [[-262, -300], [-255, -180], [-250, -60], [-238, 30], [-215, 105], [-160, 172], [-70, 212], [40, 214], [135, 185], [205, 120], [240, 40], [268, -8], [300, -28]],
  rail = [[-300, -108], [-200, -102], [-100, -100], [100, -100], [200, -103], [300, -110]],
  front = [[-200, -52], [-100, -56], [0, -58], [100, -56], [140, -54], [210, -52]],
  bank = [[-200, -52], [-205, 18], [-185, 95], [-140, 143], [-90, 166], [-8, 181], [90, 166], [140, 135], [170, 95], [195, 55], [205, 18], [210, -52]],
  cross = [[-300, 30], [-240, 24], [-205, 18], [-100, 17], [0, 20], [100, 17], [205, 18], [249, 24], [300, 34]],
  hillStreet = [[-300, -158], [-230, -150], [-170, -146], [-90, -150], [0, -146], [80, -150], [140, -140], [230, -146], [300, -152]],
  hillLoop = [[-170, -146], [-150, -185], [-75, -204], [0, -210], [70, -204], [135, -185], [140, -140]];
const water = curve(river),
  within = [...river, [300, -300]]; // the side of the river on which the town lies

/** Level ground for the stations of the cable car and the lookout: the middle, half of its width and depth, the
 * metres around it, and how much higher than the slope it lies. */
const terraces = [[152, -206, 7, 6, 12, 0], [-48, -291, 25, 10, 62, -12]];

/** Metres above the lowest ground, as if there were no river: its bed is dug by itself. */
function height(q) {
  let h = slopes(q);
  for (const [x, z, wide, deep, fade, up] of terraces) {
    const off = Math.hypot(Math.max(0, Math.abs(q[0] - x) - wide), Math.max(0, Math.abs(q[1] - z) - deep));
    if (off < fade) h += (slopes([x, z]) + up - h) * (1 - ease(off, 0, fade));
  }
  return h;
}

function slopes([x, z]) {
  const north = zOf(rail, clamp(x, -300, 300)) - 22 - z, // of the railway
    off = toLine(water, [x, z]).d;
  let h = 8 + 2 * ease(z, 220, -60);
  if (north > 0) {
    // The mountain begins softly behind the tracks and stays away from the valley of the river.
    const slope = 0.17 * (north > 16 ? north - 8 : (north * north) / 32) + 0.32 * Math.max(0, north - 112);
    h += (slope + 30 * ease(north, 84, 204) * Math.exp(-(((x + 40) / 150) ** 2))) * ease(off, 16, 90);
  } else if (!inside(within, [x, z])) {
    // The far bank rises to a wooded hill in the south-east.
    h += Math.min(24, 0.1 * Math.max(0, off - 24)) * ease(-north, 0, 60) + 0.3 * ease(x, 10, 70) * ease(z, 50, 100) * Math.max(0, off - 28);
  }
  return h;
}

/** What the ground between the streets is for. */
function zoneAt([x, z]) {
  if (z < zOf(rail, x)) {
    if (inside(hillLoop, [x, z])) return "hill";
    if (z < zOf(hillStreet, x)) return "wood";
    return x < -170 ? "farm" : x > 230 ? "wood" : "hill";
  }
  if (!inside(within, [x, z])) return x > 0 && z > 30 ? "wood" : "farm";
  if (z < zOf(front, clamp(x, -200, 210))) {
    if (x < -200 || x > 210) return "farm";
    return Math.abs(x) < 110 ? "station" : x < 0 ? "yard" : "villa";
  }
  if (!inside(bank, [x, z])) return "seaside"; // a park between the road and the river
  if (z < zOf(cross, x)) return Math.abs(x) < 100 ? "old" : "villa";
  if (z < 96) return x < -100 ? "school" : x < 100 ? "old" : "villa";
  return x < -95 ? "villa" : x < 93 ? "old" : "school"; // the lawns of the college
}

const house = (x, z, wide, deep, h, type) => ({ p: rectangle(x, z, wide, deep), h, type });

export const plan = {
  id: "solyeoul",
  title: "솔여울",
  english: { "오일장": "Five-day market", "강다리": "River bridge" },
  metro: "#2f6f8f",
  size: 600,
  seed: 41,
  height,
  zoneAt,
  streams: [{ kind: "river", w: 20, p: river }],
  rail,
  stations: [{ name: "솔여울", x: 0, z: -100, own: true }],
  streets: [
    { kind: "secondary", lanes: 4, w: 12, p: [[0, -58], [0, 20], [-5, 100], [-8, 181], [-12, 213], [-15, 300]] },
    { kind: "secondary", lanes: 4, w: 12, p: cross },
    { kind: "tertiary", lanes: 2, w: 9, p: front },
    { kind: "tertiary", lanes: 2, w: 9, p: bank },
    // Down to the underpass and up again on the other side of the tracks.
    { kind: "tertiary", lanes: 2, w: 8, p: [[140, -54], [140, -88]], straight: true },
    { kind: "tertiary", lanes: 2, w: 8, p: [[140, -114], [140, -140]], straight: true },
    { kind: "minor", p: [[-100, -56], [-100, 17], [-95, 95], [-90, 166]] },
    { kind: "minor", p: [[100, -56], [100, 17], [96, 95], [90, 166]] },
    { kind: "minor", p: [[-185, 95], [-95, 95], [-5, 100], [96, 95], [170, 95]] },
    // The small bus of the hill goes round here, up to the houses below the wood and back along the tracks.
    { kind: "minor", p: hillStreet.slice(0, 3) },
    { kind: "tertiary", lanes: 2, w: 8, p: hillStreet.slice(2, 7) },
    { kind: "minor", p: hillStreet.slice(6) },
    { kind: "tertiary", lanes: 2, w: 8, p: hillLoop },
    { kind: "minor", p: [[-90, -150], [-75, -204]], straight: true },
    { kind: "minor", p: [[80, -150], [70, -204]], straight: true },
  ],
  underpasses: [{ kind: "tertiary", w: 8, p: [[140, -88], [140, -114]], open: [true, true] }],
  // Where the ground changes its use without a street.
  fences: [
    [[-110, -56], [-110, -100]], [[110, -56], [110, -100]], [[-200, -52], [-200, -102]], [[210, -52], [210, -104]],
    [[-170, -146], [-170, -102]], [[230, -146], [230, -105]], [[-200, -52], [-250, -52]], [[210, -52], [300, -52]],
  ],
  paths: [
    [[-226, -40], [-219, 30], [-196, 98], [-147, 155], [-68, 192], [-20, 194]],
    // To the cable car, and from its upper station to the lookout.
    [[137, -174], [147, -182], [165, -190], [170, -200], [158.6, -203.4]],
    [[-43, -285], [-50, -288], [-59, -287]],
    // The way up on foot, through the wood.
    [[-120, -192.6], [-126, -222], [-144, -237], [-167, -246], [-176, -254], [-152, -256], [-129, -260], [-105, -258], [-81, -254], [-91, -263], [-96, -285], [-74, -287]],
    [[4, 195], [40, 194], [122, 166], [186, 109], [219, 38], [232, 4]],
  ],
  sites: [
    { known: ["솔여울 오일장", "market"], keep: rectangle(-50, 63, 76, 52), buildings: [house(-50, 50, 58, 16, 7, 3)] },
    { keep: rectangle(0, -86, 140, 52), buildings: [] }, // the station, see places.js
    { known: ["솔여울읍사무소", "civic"], keep: rectangle(55, -20, 46, 38), buildings: [house(55, -24, 32, 15, 12, 2)] },
    // Its door looks at the street of the station, and its coaches leave by the main street.
    { known: ["솔여울터미널", "terminal"], keep: rectangle(-131, -20, 46, 62), buildings: [house(-131, -32, 40, 16, 9, 2)] },
    { known: ["솔여울탕", "bath"], keep: rectangle(40, 80, 26, 28), buildings: [house(40, 80, 17, 13, 10, 2)] },
    { known: ["솔여울어린이집", "kindergarten"], keep: rectangle(136, 74, 34, 32), buildings: [house(136, 70, 26, 11, 7, 2)] },
    { known: ["역전여관", "inn"], keep: rectangle(20, -38, 20, 26), buildings: [house(20, -37, 12, 12, 15, 2)] },
    { known: ["역전공영주차장", "parkingdeck"], keep: rectangle(90, -78.5, 36, 31), buildings: [house(90, -81, 28, 17, 9.3, 2)] },
    { known: ["솔여울대학", "campus"], keep: rectangle(121, 116, 50, 32), buildings: [house(121, 113, 40, 14, 17, 2)] },
    { known: ["솔여울초등학교", "school"], keep: rectangle(-148, 56, 86, 66), buildings: [house(-150, 33.5, 62, 12, 12, 2)] },
  ],
  // Up the mountain behind the houses, to the lookout.
  cableCars: [{ p: [[152, -206], [92, -230], [2, -266], [-34, -281]] }],
  tall: [["lookout", -66, -283, 0, 0]],
  pitches: [[-148, 64, "", 60, 34, 0]],
  parking: [rectangle(-90, -78.5, 34, 29)],
  rows: [[[-210, -41], [-212, -23], [-214, 9], [-211, 37], [-205, 65], [-196, 91], [-181, 117], [-160, 138], [-137, 156], [-112, 168], [-85, 176], [-58, 183], [-29, 188]]],
  stops: [[-12, -48], [10, 32], [-60, 28], [20, -205], [-100, -192], [-40, -152], [70, -210], [-60, -210], [50, -143]],
  sites3d: [["솔여울역", 0, -80, 0.9], ["오일장", -50, 68, 0.8], ["산비탈 마을", 0, -170, 1], ["철교", -252, -106, 0.8], ["강다리", -10, 205, 1]],
};
