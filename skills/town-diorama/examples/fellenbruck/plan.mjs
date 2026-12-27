// Fellenbruck, a small old European town that does not exist: a square with a fountain, houses wall to
// wall around it, a church, a watchtower on the hill behind, and in the east a canal between quays of
// stone, where the brook of the town ends. The first town with the theme "european".
//
// Points are [x, z] in metres from the middle of the town, +x east, +z south, up to 300 each way.
import { along, curve, inside, lengthOf, toLine } from "#maker/geometry.mjs";
import { climb, glade, height, mill, tower, vineyard } from "./models/land.js";

const ring = [[-104, -2], [-97, -40], [-70, -72], [-32, -82], [-6, -90], [40, -93], [82, -76], [98, -46], [104, -14], [101, 22], [78, 50], [40, 56], [6, 62], [-36, 66], [-74, 50], [-93, 26], [-104, -2]],
  west = [[-144, 5], [-150, -38], [-112, -84], [-62, -108], [2, -114]],
  north = [[2, -114], [44, -126], [94, -118], [146, -126], [180, -121], [228, -119], [268, -122], [300, -116]],
  east = [[94, -118], [120, -84], [146, -58], [152, -21]],
  main = [[152, -21], [183, -28], [231, -31], [270, -30], [300, -36]],
  brook = [[-300, 62], [-200, 74], [-130, 84], [-60, 96], [8, 94], [80, 86], [140, 96], [205, 88]],
  south = [[-300, 118], [-200, 128], [-110, 136], [4, 138], [110, 132], [180, 137], [228, 139], [266, 138], [300, 144]],
  low = [[-110, 136], [-109, 166], [-98, 187], [-76, 196], [-50, 198], [6, 196], [62, 199], [86, 197], [104.4, 187.6], [111, 166], [110, 132]],
  canal = [[217, -300], [211, -210], [204, -118], [207, -30], [210, 40], [204, 138], [207, 220], [217, 300]],
  far = [[268, -122], [266, -76], [270, -30], [272, 30], [270, 84], [266, 138]],
  CANAL = { wide: 14, quay: 12 };
const water = curve(canal);
/** A line beside the canal, `off` metres from its middle, positive in the east, between two places along it. */
function besideCanal(off, from, to, step = 8) {
  const n = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / n,
      [[a, b], [c, d]] = [along(water, Math.max(0, s - 1)), along(water, Math.min(lengthOf(water), s + 1))],
      [x, z] = along(water, s),
      l = Math.hypot(c - a, d - b);
    return [x + ((d - b) / l) * off, z - ((c - a) / l) * off];
  });
}
/** Metres along the canal to where it is `z` south. */
const reach = (z) => {
  let s = 0;
  while (along(water, s)[1] < z) s += 1;
  return s;
};
// The streets behind the quays lead from the northern bridge to the southern one.
const lane = (side) => besideCanal(side * (CANAL.wide / 2 + CANAL.quay + 5.1), reach(-118), reach(138)),
  [westQuay, eastQuay] = [lane(-1), lane(1)];
/** The quays between the bridges, open where the brook comes in. */
const quays = [[-1, [[-107, -41], [-19, 74], [103, 127]]], [1, [[-107, -41], [-19, 127]]]].flatMap(([side, parts]) =>
  parts.map(([a, b]) => [CANAL.quay, besideCanal(side * (CANAL.wide / 2 - 0.9), reach(a), reach(b), 23)]));
/** Limes stand on the western quay, and the cafés on the other. */
const limes = [[-104, -44], [-16, 72]].map(([a, b]) => besideCanal(-(CANAL.wide / 2 + 8.4), reach(a), reach(b)));

/** Fruit trees on the meadow in the south, in lines as its plots lie. */
const orchard = [-11, 0, 11].map((off) => [[-76, 238], [-24, 290]].map(([x, z]) => [x + off * Math.SQRT1_2, z - off * Math.SQRT1_2]));

const road = { west: [[-300, 24], [-200, 18], [-144, 5], [-104, -2], [-64, 0], [-32, -2]], east: [[32, -4], [66, -8], [104, -14], ...main] };
/** The tram comes along the western street, passes the fountain in the south, and leaves over the bridge. */
const HALT = 9.6, // the z of its stop on the square
  swing = (x0, z0, x1, z1) => Array.from({ length: 9 }, (_, i) => [x0 + ((x1 - x0) * i) / 8, z0 + ((z1 - z0) * (1 - Math.cos((Math.PI * i) / 8))) / 2]),
  tram = [...road.west.slice(0, 5), [-55, -0.6], ...swing(-48, -1, -12, HALT), ...swing(4, HALT, 46, -5.4), [53, -6.2], ...road.east.slice(1)];

/** The z of a line that leads from west to east, at x. */
const zOf = (line, x) => {
  const i = Math.max(1, line.findIndex(([u]) => u >= x)),
    [[a, b], [c, d]] = [line[i - 1], line[i]];
  return b + ((d - b) * (x - a)) / (c - a);
};
/** What the ground between the streets is for, by a point in its middle. */
function zoneAt([x, z]) {
  if (Math.abs(x) < 32 && z > -28 && z < 24) return "station";
  if (inside(ring, [x, z])) return "burgher";
  if (z < zOf([[-300, 40], [-112, -84], [-62, -108], ...north], x) && inside(glade, [x, z])) return "meadow";
  const { d } = toLine(water, [x, z]),
    town = z > zOf(north, Math.max(2, x)) && z < zOf(south, x);
  if (d < 24) return town ? "station" : "farm"; // the quays
  if (x > 190) return town && x < 268 ? "burgher" : "farm";
  if (inside([...west, ...north.slice(1, 3), ...east.slice(1)], [x, z])) return "cottage";
  if (inside(low, [x, z])) return "row";
  // Between the old town and the canal.
  if (town && (x > 146 || (x > 94 && z < -34))) return z < zOf(brook, x) ? "burgher" : "farm";
  if (z > zOf(brook, x)) return Math.abs(x) < 112 && z < zOf(south, x) ? "row" : "farm";
  if (z > zOf([[-300, 24], [-200, 18], [-144, 5], [152, -21], [300, -34]], x)) return x > -140 ? "cottage" : "farm";
  return z < (x < -60 ? -96 - 0.2 * (x + 60) : zOf([[-60, -108], ...north], x)) && x < 150 ? "wood" : "farm";
}

const square = { kind: "minor", straight: true };
export const plan = {
  id: "fellenbruck",
  title: "펠렌브루크",
  english: { "광장": "Market square", "트램": "Tram stop" },
  theme: "european",
  size: 600,
  seed: 7,
  poles: false,
  height,
  zoneAt,
  streams: [{ kind: "stream", p: brook }, { kind: "river", w: CANAL.wide, deep: 2.2, p: canal }],
  quays,
  streets: [
    { ...square, p: [[-32, -28], [32, -28]] },
    { ...square, p: [[32, -28], [32, 24]] },
    { ...square, p: [[32, 24], [-32, 24]] },
    { ...square, p: [[-32, 24], [-32, -28]] },
    { kind: "minor", p: ring },
    { kind: "minor", p: west },
    { kind: "minor", p: north },
    { kind: "minor", p: east },
    { kind: "tertiary", p: road.west },
    { kind: "tertiary", p: road.east },
    { kind: "tertiary", p: [[2, 24], [5, 42], [6, 62], [8, 94], [4, 138], [6, 196], [12, 250], [8, 300]] },
    { kind: "minor", p: [[-2, -28], [-8, -58], [-6, -90], [2, -114]] },
    { kind: "tertiary", lanes: 2, p: south }, // the country road, on which the cars and the bus go
    { kind: "minor", p: low },
    { kind: "minor", p: [[-52, 137], [-50, 198]] },
    { kind: "minor", p: [[58, 135], [62, 199]] },
    { kind: "minor", p: westQuay },
    { kind: "minor", p: eastQuay },
    { kind: "minor", p: far },
  ],
  fences: [glade, [[-144, 5], [-140, 82]], [[152, -21], [146, 96]], [[-112, 87], [-112, 136]], [[112, 92], [112, 132]], [[-134, -58], [-300, -84]]],
  paths: [climb],
  // The square fills the block between its four streets, and everything else looks at the street or the water beside it.
  landmarks: [
    { kind: "square", x: 0, z: -2 },
    { kind: "townhall", x: -20, z: -41.6, look: "red" },
    { kind: "church", x: 23, z: -62, turn: 270, look: "spire" },
    { kind: "ruin", x: tower[0], z: tower[1], turn: 0 },
    { kind: "windmill", x: mill[0], z: mill[1], turn: 0 },
    { kind: "crane", x: 217.5, z: 98 },
    { kind: "vineyard", ring: vineyard },
  ],
  rows: [...limes, ...orchard],
  trams: [{ p: tram, stops: [[-172, 13], [-4, HALT], [128, -18], [251, -30.5]] }],
  stops: [[-60, 141], [40, 131]],
  sites3d: [["광장", 0, -2, 0.8], ["운하", 209, 10, 0.8], ["교회", 22, -62, 0.8], ["트램", 128, -18, 0.5], ["풍차", ...mill, 0.6], ["돌다리", 8, 94, 0.7], ["시청", -19, -36, 0.6], ["망루", ...tower, 0.6]],
};
