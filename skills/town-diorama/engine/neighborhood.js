import * as T from "three";
import { planted } from "#town/places.js";
import { sites } from "./town-sites.js";
import { parksIn } from "./aisle-parks.js";
import {
  ALLEY_BUDGET,
  ALLEY_CLEAR,
  ALLEY_SHARE,
  alleyKind,
  alleyPlaces,
  drawAlley,
} from "./alley-detail.js";
import { onLotWays } from "./alley-guard.js";
import { addCourtyards, COURTYARD_SHARE } from "./courtyard-detail.js";
import { plannedLots } from "./lot-surface.js";
import { cornerOf, drawCorner, drawElder, drawPocket, paving as pocketPaving, pocketOf, pocketSize, trodden } from "./pocket-parks.js";
import { drawGate, GATE_CAP, legOf, WING } from "./estate-gates.js";
import { drawParkGate, drawRamp, STANDS } from "./park-gates.js";
import { noise } from "./region-facades.js";
import { BACK, chooseBenches, FEET, sitters } from "./neighborhood-life.js";
import { CHUNK } from "./chunk-size.js";
import { COURTS } from "./court-rows.js";
import { fieldIn, lanesOf, pitchesOf } from "./pitch-plan.js";
import { arc, crosses, inscribe, meets, odd, sizeOf, stadium, wrap } from "./plan-geometry.js";
import { playground, playgroundProps, playKerb, playOutline, playStyle } from "./playgrounds.js";
import {
  gardenProps,
  lookAt,
  pavilionProps,
  picnic,
  shelters,
  sportProps,
} from "./park-props.js";

// Life between the buildings, for the close-up of one regional chunk: sports
// grounds, playgrounds, school yards, park furniture and car parks. All of it
// joins the chunk's own mesh, so it adds no draw call, texture or animation.

const UNIT = 150, // metres
  RISE = 1.65 / UNIT; // units per metre of height
const [WIDE, DEEP] = CHUNK;
const HOME = 1; // building type of apartments
// Codes of the `facade` attribute, see buildingMaterial() in region.js.
const SOLID = -1,
  LIT = -3;
// Most vertices per chunk, never exceeded.
const CAP = 18000,
  COMPACT_CAP = 4200;
// The same for the nets of goals and the shelters of teams, which come last and on top of these,
// so that they never take the place of anything else. Phones do without them.
export const FITTINGS_CAP = 3600;
// Sports grounds and playgrounds follow the ground instead of standing on a level base.
const STEEPEST = 0.08, // slope of a flat pitch at most
  WALL = 3, // metres the edge of a flat pitch could stand up before the ground is too uneven
  KERB = 0.05, // metres a surface lies above the ground, or above the pitch around it
  EVEN = 0.07, // metres of edge up to which a surface stays flat
  THIN = 0.3, // share of its height that paint keeps on such a low surface
  ROOT = 0.15, // metres that equipment reaches below its surface, past the ground
  APRON = 0.9, // metres of concrete around a court, less than any plot keeps clear
  SEAM = 0.25, // metres of the dark joint between the two
  TERRAIN = 60 / UNIT, // grid of the terrain, which starts at the corner of every chunk
  HUGS = 0.26; // metres above a surface up to which everything is paint on it
// Among the invented plots:
const DRAPED = new Set(["playground", "garden", "picnic"]);

const paint = (list) =>
  Object.fromEntries(Object.entries(list).map(([k, v]) => [k, new T.Color(v)]));
export const C = paint({
  stone: "#c9c0ab",
  paving: "#ddd2b8",
  line: "#fbf7e8",
  grass: "#6fa765",
  mown: "#80b670",
  clay: "#bd6f50",
  sand: "#dfc797",
  court: "#6f9d5f",
  rim: "#547a49",
  key: "#b76a4b",
  brick: "#b4694c",
  earth: "#d2a176",
  trodden: "#c99669",
  yard: "#dccaa2",
  worn: "#d3bf94",
  chalk: "#f0e6cb", // thin, so the sand shows through
  concrete: "#b7b1a4",
  hedge: "#5d8f5a",
  steel: "#d5d9d3",
  dark: "#4a5350",
  wood: "#a5754c",
  pillar: "#8c4a35",
  tile: "#3f6660",
  glow: "#ffdc9a",
  orange: "#e8793a",
  yellow: "#f0bd45",
  mint: "#79bba4",
  soil: "#8b6f50",
  glass: "#465a62",
  shade: "#69726e",
  apron: "#cdbfa6",
  bed: "#4a7338",
  seam: "#7d7564",
  mesh: "#5d7463",
  net: "#e4e8e0",
});
// The shrubs of a garden: mostly green, and some in one quiet color of bloom.
const [hedges, blooms] = [["#4b7a3a", "#5d8a40", "#3d6b3a"], ["#a5545c", "#b98a7c", "#8d7f9c", "#cdbf9a"]].map((list) =>
  list.map((c) => new T.Color(c)));

// ---------------------------------------------------------------- plan geometry
// A plot is a turned rectangle in map units: centre x and z, direction (c, s) of
// its long side, and half extents a and b.

const overlap = (p, q) => p[0] < q[1] && p[1] > q[0] && p[2] < q[3] && p[3] > q[2];
const holds = (box, x, z) => x >= box[0] && x <= box[1] && z >= box[2] && z <= box[3];

const ringsOf = (o) => (o.p ? [o.p] : o.rings);
/** Even-odd over all rings, so holes stay outside. */
const inside = (o, x, z) =>
  holds(o.box, x, z) && ringsOf(o).reduce((sum, r) => sum !== odd(r, x, z), false);

/** Tiles cut large areas along the axes. Those edges are not real borders. */
const isCut = ([x, z], [u, v]) =>
  (Math.abs(x - u) < 1e-6 || Math.abs(z - v) < 1e-6) && Math.hypot(x - u, z - v) > 0.05;

const plotAt = (x, z, c, s, length, width) => ({
  x,
  z,
  c,
  s,
  a: length / 2 / UNIT,
  b: width / 2 / UNIT,
});
function boxOf({ x, z, c, s, a, b }, margin = 0) {
  const w = Math.abs(c) * a + Math.abs(s) * b + margin,
    d = Math.abs(s) * a + Math.abs(c) * b + margin;
  return [x - w, x + w, z - d, z + d];
}
const contained = (plot, area) =>
  inside(area, plot.x, plot.z) && !area.rings.some((r) => crosses(plot, r));

function apart(p, q, gap) {
  const dx = q.x - p.x,
    dz = q.z - p.z;
  if (Math.hypot(dx, dz) > Math.hypot(p.a, p.b) + Math.hypot(q.a, q.b) + gap) return true;
  const c = Math.abs(p.c * q.c + p.s * q.s),
    s = Math.abs(p.c * q.s - p.s * q.c);
  return (
    Math.abs(dx * p.c + dz * p.s) > p.a + q.a * c + q.b * s + gap ||
    Math.abs(dz * p.c - dx * p.s) > p.b + q.a * s + q.b * c + gap ||
    Math.abs(dx * q.c + dz * q.s) > q.a + p.a * c + p.b * s + gap ||
    Math.abs(dz * q.c - dx * q.s) > q.b + p.a * s + p.b * c + gap
  );
}

// ---------------------------------------------------------------- coarse index
class Grid {
  cells = new Map();
  constructor(size) {
    this.size = size;
  }
  /** Calls visit(key) for the cells of a box until one returns true. */
  walk([x0, x1, z0, z1], visit) {
    const k = this.size;
    for (let i = Math.floor(x0 / k); i <= Math.floor(x1 / k); i++)
      for (let j = Math.floor(z0 / k); j <= Math.floor(z1 / k); j++)
        if (visit((i + 4096) * 8192 + j + 4096)) return true;
    return false;
  }
  put(box, item) {
    this.walk(box, (key) => {
      const list = this.cells.get(key);
      if (list) list.push(item);
      else this.cells.set(key, [item]);
    });
  }
  some(box, test) {
    return this.walk(box, (key) => this.cells.get(key)?.some(test));
  }
  /** Items whose own box meets this one, in the order they were put. */
  near(box) {
    const found = new Set();
    this.some(box, (item) => {
      if (overlap(item.box, box)) found.add(item);
    });
    return [...found].sort((a, b) => a.order - b.order);
  }
}

const STRIDE = 65536; // packs a road and one of its segments into a number
const indexes = new WeakMap();
/** Made once per map. It refers to the map's own objects and copies no outline. */
export function prepareNeighborhood(map) {
  let index = indexes.get(map);
  if (index) return index;
  const solids = new Grid(0.5),
    lines = new Grid(0.5),
    given = new Grid(4),
    grounds = new Grid(4);
  const pitches = pitchesOf(map),
    items = new Map(); // of those
  // Nothing stands in a driving range or below a pylon, either.
  for (const b of [...map.buildings, ...(map.ranges ?? []), ...(map.footings ?? [])]) solids.put(b.box, b);
  map.areas.forEach((area, order) => {
    const { kind, rings, box } = area;
    const item = { kind, rings, box, order };
    if (kind === "water") solids.put(box, area);
    else if (kind === "pitch" || kind === "playground") {
      solids.put(box, area);
      const ground = { ...item, size: sizeOf(rings[0]), pitch: pitches.get(area) };
      if (ground.pitch) items.set(ground.pitch, ground);
      given.put(box, ground);
    } else if (kind === "school" || kind === "park" || kind === "residential")
      grounds.put(box, { ...item, size: sizeOf(rings[0]), level: area.level, use: area.use, elder: area.elder });
  });
  const ways = [...map.roads, ...map.streams];
  // Half width plus a verge. Stations stand on both sides of their rails.
  const reach = ways.map(
    ({ kind, w }) =>
      (kind === "rail" ? 24 : kind === "path" ? 1 : kind ? w / 2 + 1.5 : w / 2 + 3) / UNIT,
  );
  ways.forEach(({ p }, n) => {
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        [u, v] = p[i];
      lines.put(
        [Math.min(x, u), Math.max(x, u), Math.min(z, v), Math.max(z, v)],
        n * STRIDE + i,
      );
    }
  });
  index = { solids, lines, given, grounds, ways, reach, items, decks: new Map() };
  indexes.set(map, index);
  return index;
}
const isGiven = ({ kind }) => kind === "pitch" || kind === "playground";

/** Whether buildings, water, roads or mapped sports grounds are in the way. */
function blocked(index, plot, { margin = 1, paths = true, sports = true, tracks = sports, roads = true } = {}) {
  const gap = margin / UNIT;
  const { solids, lines, ways, reach } = index;
  const box = boxOf(plot, gap + 4 / UNIT);
  if (
    solids.some(box, (o) => {
      if (!overlap(o.box, box) || (!sports && isGiven(o))) return false;
      const pad = gap + (o.kind === "water" ? 4 : 1) / UNIT;
      return ringsOf(o).some((r) => crosses(plot, r, pad)) || inside(o, plot.x, plot.z);
    })
  )
    return true;
  return roads && lines.some(boxOf(plot, gap + 24 / UNIT), (code) => {
    const n = Math.floor(code / STRIDE),
      i = code % STRIDE,
      { p, kind } = ways[n];
    if (!paths && kind === "path") return false;
    // Mapped grounds may really lie right beside a railway, and so may a pocket park.
    const verge = kind === "rail" && !tracks ? 5 / UNIT : reach[n];
    return meets(plot, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], verge + gap);
  });
}

// ---------------------------------------------------------------- drawing
const tau = Math.PI * 2;
const circle = (u, v, r, n) => arc(u, v, r, 0, tau, n).slice(0, n);
const rect = (u, v, w, d) => [
  [u - w / 2, v - d / 2],
  [u + w / 2, v - d / 2],
  [u + w / 2, v + d / 2],
  [u - w / 2, v + d / 2],
];

/**
 * Draws in local metres: u along the plot, v across it, h above `y`. The turn
 * keeps the handedness of the map, so a counterclockwise walk faces down. A `low` pen
 * is for surfaces near the ground: its paint is thin and its equipment has roots.
 */
function pen(batch, { x, z, c, s }, y, low = false) {
  const paintAt = (h) => (low && h > 0 && h <= HUGS ? h * THIN : h);
  const root = (h) => (low && h >= 0 && h <= ROOT ? -ROOT : h);
  const at = (u, v) => [x + (u * c - v * s) / UNIT, z + (u * s + v * c) / UNIT];
  const point = ([u, h, v]) => {
    const [px, pz] = at(u, v);
    return [px, y + h * RISE, pz];
  };
  /** A flat convex face, wound to agree with its normal. */
  function face(points, [nx, ny, nz], color) {
    const [a, b, d] = points;
    const e = b.map((k, i) => k - a[i]),
      f = d.map((k, i) => k - a[i]);
    const turn =
      (e[1] * f[2] - e[2] * f[1]) * nx +
      (e[2] * f[0] - e[0] * f[2]) * ny +
      (e[0] * f[1] - e[1] * f[0]) * nz;
    const list = turn < 0 ? [...points].reverse() : points;
    const first = batch.position.length / 3;
    for (const p of list) batch.push(...p, nx, ny, nz, color, 0, 0, SOLID);
    for (let i = 2; i < list.length; i++) batch.index.push(first, first + i - 1, first + i);
  }
  /** A slanted face seen from above, or from below for its shadow. */
  function slope(corners, color, under = false) {
    const points = corners.map(point);
    const [a, b, d] = points.map((p) => new T.Vector3(...p));
    const n = b.sub(a).cross(d.sub(a)).normalize();
    if (n.y < 0 !== under) n.negate();
    face(points, [n.x, n.y, n.z], color);
  }
  function flat(points, h, color) {
    face(points.map(([u, v]) => point([u, paintAt(h), v])), [0, 1, 0], color);
  }
  function box(u, v, w, d, from, top, wall, roof = wall, kind = SOLID) {
    const foot = root(from);
    batch.add(
      rect(u, v, w, d).map(([p, q]) => at(p, q)),
      y + foot * RISE,
      y + top * RISE,
      top - foot,
      wall,
      roof,
      kind,
    );
  }
  /** An upright block over any outline. */
  function prism(points, from, top, wall, roof = wall) {
    const foot = root(from);
    batch.add(
      points.map(([p, q]) => at(p, q)),
      y + foot * RISE,
      y + top * RISE,
      top - foot,
      wall,
      roof,
      SOLID,
    );
  }
  /** A painted line with mitred corners. */
  function line(points, width, h, color, closed = false) {
    const n = points.length,
      first = batch.position.length / 3;
    const way = (p, q) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    };
    points.forEach((p, i) => {
      const last = closed ? points[(i + n - 1) % n] : points[i - 1],
        next = closed ? points[(i + 1) % n] : points[i + 1];
      const d = way(last ?? p, last ? p : next),
        e = next ? way(p, next) : d;
      const mu = -d[1] - e[1],
        mv = d[0] + e[0];
      const k = width / Math.max(0.5, mu * mu + mv * mv);
      for (const side of [k, -k])
        batch.push(...point([p[0] + mu * side, paintAt(h), p[1] + mv * side]), 0, 1, 0, color, 0, 0, SOLID);
    });
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = first + 2 * i,
        b = first + 2 * ((i + 1) % n);
      batch.index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  /** A square bar between two points [u, h, v]. */
  function bar(from, to, width, color) {
    const a = new T.Vector3(...point([from[0], root(from[1]), from[2]])),
      b = new T.Vector3(...point([to[0], root(to[1]), to[2]]));
    const d = b.clone().sub(a).normalize();
    const side = new T.Vector3(0, 1, 0).cross(d);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    const up = d.clone().cross(side);
    const r = width / 2 / UNIT;
    for (const [n, m] of [
      [side, up],
      [up, side],
    ])
      for (const sign of [-1, 1]) {
        const corner = (p, k) =>
          p.clone().addScaledVector(n, sign * r).addScaledVector(m, k * r).toArray();
        face(
          [corner(a, -1), corner(b, -1), corner(b, 1), corner(a, 1)],
          n.clone().multiplyScalar(sign).toArray(),
          color,
        );
      }
  }
  /** A pointed roof with a soffit, which casts its shadow. */
  function roof(u, v, r, low, top, n, color) {
    const eave = circle(u, v, r, n).map(([p, q]) => [p, low, q]);
    eave.forEach((p, i) => slope([p, eave[(i + 1) % n], [u, top, v]], color));
    slope(eave, color, true);
  }
  return {
    at,
    y,
    slope,
    flat,
    box,
    prism,
    line,
    bar,
    roof,
    /** The same pen, moved and turned on the plot. */
    move(u, v, turn = 0) {
      const [px, pz] = at(u, v),
        p = Math.cos(turn),
        q = Math.sin(turn);
      return pen(batch, { x: px, z: pz, c: c * p - s * q, s: s * p + c * q }, y, low);
    },
  };
}
/**
 * The joint around a surface and, where there is room, its concrete apron: bands centred
 * on the outline between the ground and the surface, whose inner halves stay hidden.
 */
function border(p, outline, apron) {
  if (apron) p.line(outline, 2 * APRON, -0.6 * KERB, C.apron, true);
  p.line(outline, 2 * SEAM, -0.3 * KERB, C.seam, true);
}

function bench(p) {
  p.box(0, 0, 1.8, 0.55, -0.4, 0.45, C.wood);
  p.box(0, 0.3, 1.8, 0.12, 0.45, 0.95, C.wood);
}
function lamp(p, height = 4) {
  p.box(0, 0, 0.18, 0.18, -0.4, height, C.dark);
  p.box(0, 0, 0.6, 0.6, height, height + 0.5, C.glow, C.dark, LIT);
}
/** Metres between the strings of a net, far wider than real ones, which would be a grey veil. */
const MESH = 0.75,
  STRING = 0.035;
/** Of a goal `half` metres to each post: as tall as real ones of that width. */
const tall = (half) => (half * 2) / 3;
/** A goal on the line at `u`, whose net is for hang(). */
function goal(p, side, u, half, compact) {
  const high = tall(half),
    thick = compact ? 0.22 : 0.14;
  for (const v of [-half, half]) p.box(u, v, thick, thick, 0, high, C.line);
  p.box(u, 0, thick, 2 * half + thick, high - thick, high, C.line);
  return [side, u, half];
}
/** The net of a goal(). It falls to the ground behind that, on the `side` away from the pitch. */
function hang(p, [side, u, half]) {
  const high = tall(half),
    back = u + side * high * 0.8;
  for (const v of [-half, half]) p.bar([u, high - 0.05, v], [back, ROOT + 0.01, v], 0.07, C.steel);
  p.box(back, 0, 0.09, 2 * half + 0.09, 0, 0.14, C.steel);
  /** A flat string from one point to another, `[du, dh, dv]` to each side, seen from both faces. */
  const string = (a, b, [du, dh, dv]) => {
    const edge = [[a, -1], [b, -1], [b, 1], [a, 1]].map(([[m, h, v], k]) => [m + k * du, h + k * dh, v + k * dv]);
    for (const under of [false, true]) p.slope(edge, C.net, under);
  };
  const at = (k) => [u + (back - u) * k, high * (1 - k)],
    slant = Math.hypot(back - u, high),
    along = [((back - u) / slant) * STRING / 2, (-high / slant) * STRING / 2, 0];
  const n = Math.round((2 * half) / MESH);
  for (let i = 1; i < n; i++) {
    const v = ((2 * i) / n - 1) * half;
    string([...at(0), v], [...at(1), v], [0, 0, STRING / 2]);
  }
  for (let k = MESH; k < slant - 0.2; k += MESH) {
    const [m, h] = at(k / slant);
    string([m, h, -half], [m, h, half], along);
    // The triangles beside the posts.
    for (const v of [-half, half]) string([u, h, v], [m, h, v], [0, STRING / 2, 0]);
  }
}
function football(p, L, W, compact) {
  const a = L / 2 - Math.min(3, L * 0.05),
    b = W / 2 - Math.min(3, W * 0.05);
  for (let i = 0; i < 4; i++)
    p.flat(rect(-a + ((4 * i + 1) * a) / 8, 0, a / 4, 2 * b), 0.06, C.mown);
  p.line(rect(0, 0, 2 * a, 2 * b), 0.35, 0.14, C.line, true);
  p.line([[0, -b], [0, b]], 0.35, 0.14, C.line);
  p.line(circle(0, 0, Math.min(9.15, b * 0.3), compact ? 8 : 18), 0.35, 0.14, C.line, true);
  for (const side of [-1, 1]) {
    for (const [deep, half] of compact ? [[0.31, 0.58]] : [[0.31, 0.58], [0.11, 0.28]])
      p.line(
        [
          [side * a, -b * half],
          [side * a * (1 - deep), -b * half],
          [side * a * (1 - deep), b * half],
          [side * a, b * half],
        ],
        0.3,
        0.14,
        C.line,
      );
  }
  return [-1, 1].map((side) => goal(p, side, side * a, Math.min(3.66, b * 0.2), compact));
}
function floodlights(p, L, W) {
  for (const u of [-L * 0.32, L * 0.32])
    for (const v of [-W / 2 + 0.7, W / 2 - 0.7]) {
      p.box(u, v, 0.45, 0.45, 0, 15, C.steel);
      p.box(u, v, 3.4, 0.6, 14.4, 16, C.glow, C.steel, LIT);
    }
}
function track(p, L, W, compact, infield, soil) {
  const bend = compact ? 6 : 14,
    band = lanesOf(W);
  p.flat(stadium(L, W, bend), 0.04, C.clay);
  p.flat(stadium(L - 2 * band, W - 2 * band, bend), 0.08, infield && soil === "sand" ? C.yard : C.grass);
  const lanes = compact ? 2 : 6;
  for (let i = 0; i <= lanes; i++) {
    const inset = 0.4 + ((band - 0.4) * i) / lanes;
    p.line(stadium(L - 2 * inset, W - 2 * inset, bend), 0.22, 0.12, C.line, true);
  }
  // The finish, on the home straight.
  p.flat(rect((L - W) / 2 - 2, W / 2 - band / 2, 0.8, band), 0.16, C.line);
  if (infield && soil !== "sand") return football(p, L - W * 0.62 - band, (W - 2 * band) * 0.84, compact);
}
/** A ground whose edge is a track, though it has no round ends: only the infield is drawn. */
function rim(p, L, W, soil) {
  const band = Math.min(5, W * 0.12),
    [a, b, r] = [L / 2 - band, W / 2 - band, Math.min(9, W * 0.16)];
  const corners = [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([i, j], k) =>
    arc(i * (a - r), j * (b - r), r, ((k - 1) * Math.PI) / 2, (k * Math.PI) / 2, 4));
  p.flat(corners, 0.06, soil === "sand" ? C.yard : C.grass);
}
/**
 * The bare yard of a school: sand, darker where everybody runs, and a field with its goals within that.
 * Such a yard has no paint. It is marked with chalk powder before a match, which feet and rain soon thin out.
 */
function yard(p, L, W, compact) {
  const bend = compact ? 6 : 12,
    [l, w] = [L - 8, W - 8];
  if (w < 14) return;
  p.flat(stadium(Math.max(l, w), w, bend), 0.05, C.worn);
  p.flat(stadium(Math.max(l, w) - 7, w - 7, bend), 0.08, C.yard);
  if (l <= 38) return;
  // The largest field whose corners keep out of the bends of the track.
  const bow = (w - 7) / 2,
    a = (l - w) / 2 + bow * 0.6,
    b = bow * 0.74,
    chalk = (points, closed) => p.line(points, 0.3, 0.12, C.chalk, closed);
  for (const inset of [0.4, 6.6]) chalk(stadium(l - inset, w - inset, bend), true);
  chalk([[l / 2 - w / 2, w / 2 - 3.3], [l / 2 - w / 2, w / 2 - 0.2]]); // where a race begins
  chalk(rect(0, 0, 2 * a, 2 * b), true);
  chalk([[0, -b], [0, b]]);
  chalk(circle(0, 0, Math.min(9.15, b * 0.34), bend + 4), true);
  for (const side of [-1, 1]) chalk([[side * a, -b * 0.55], [side * a * 0.72, -b * 0.55], [side * a * 0.72, b * 0.55], [side * a, b * 0.55]]);
  return [-1, 1].map((side) => goal(p, side, side * a, 2.5, compact));
}
/**
 * The surface and lines of a sport, by the pen `q` over the whole ground of `L` by `W` metres
 * and `p` over the `l` by `w` that fit into its outline. The close-up model and the painted map
 * share this, see pitch-paint.js. `share` is that of the ground which a track takes, and `hosting`
 * tells that the field inside is a ground of its own.
 * Returns what to equip as [pen, kind, length, width, goals], or null.
 */
export function markGround({ sport, track: share, courts, soil, whole, host }, { p, q, l, w, L, W }, compact, hosting) {
  if (sport === "track") {
    const goals = track(q, L * share, W * share, compact, !hosting, soil);
    return [q, "track", L * share, W * share, goals];
  }
  if (hosting || !sport) return null;
  if (courts) {
    const spots = courts.map(({ u, v, turned }) => p.move(u, v, turned ? Math.PI / 2 : 0));
    const draw = { tennis, basketball }[sport] ?? netCourt;
    const place = host?.sport === sport ? host.whole : whole; // courts within a ground of them
    spots.forEach((spot, i) => draw(spot, courts[i].l, courts[i].w, compact, place, sport));
    return [spots[0], sport, courts[0].l, courts[0].w];
  }
  let goals;
  if (sport === "baseball") baseball(p, l, w, compact);
  else if (sport === "small") netCourt(p, l, w, compact, whole);
  else if (sport === "running") rim(p, l, w, soil);
  else if (sport === "yard") goals = yard(p, l, w, compact);
  else if (sport === "gateball") gateball(p, Math.min(l - 1.5, 25), Math.min(w - 1.5, 20));
  else if (sport === "hard") skate(p, l, w, compact);
  else if (sport === "football") goals = football(p, l, w, compact);
  return [p, sport, l, w, goals];
}
/** Half of the tennis grounds are of clay, all in one tone, the others green within red. */
const ofClay = ({ x, z }) => noise(x * 3, z * 5) < 0.45;
/**
 * The tone of the ground around all lines of a sport, and whether it is paved or sand, so that
 * it has an edge instead of a grass bank.
 */
export function groundOf({ sport, whole, host }) {
  const place = host?.sport === sport ? host.whole : whole;
  const tone = {
    football: C.grass, baseball: C.grass, yard: C.yard, running: C.clay, gateball: C.sand, hard: C.concrete,
    tennis: ofClay(place) ? C.earth : C.brick, basketball: C.rim, badminton: C.rim, volleyball: C.brick, jokgu: C.rim, small: C.rim,
  }[sport];
  return { tone: tone ?? C.hedge, paved: Boolean(tone) && tone !== C.grass };
}

/**
 * How a basketball court lies on a plot of `L` by `W` metres, the longer first: a whole one of `k`
 * times its real size, or where that would be a toy, one basket on a long side of the plot with
 * `deep` metres in front of it.
 */
export function courtOn(L, W) {
  const k = Math.min(1.1, (L - 1.6) / 29.4, (W - 1) / 15.2);
  if (k >= 0.8) return { k };
  const half = Math.min(1, (L - 1) / 15, (W - 1) / 11);
  return half > k ? { k: half, deep: Math.min(14 * half, W - 1) } : { k };
}

function basketball(p, L, W, compact) {
  const { k, deep } = courtOn(L, W),
    b = 7.5 * k,
    n = compact ? 8 : 14;
  if (deep) {
    // +u from the basket into the court
    const q = p.move(0, -deep / 2, Math.PI / 2);
    q.flat(rect(deep / 2, 0, deep, 2 * b), 0.05, C.court);
    q.line(rect(deep / 2, 0, deep, 2 * b), 0.22, 0.14, C.line, true);
    return basket(q, k, compact);
  }
  const a = 14 * k;
  p.flat(rect(0, 0, 2 * a, 2 * b), 0.05, C.court);
  p.line(rect(0, 0, 2 * a, 2 * b), 0.22, 0.14, C.line, true);
  p.line([[0, -b], [0, b]], 0.22, 0.14, C.line);
  p.flat(circle(0, 0, 1.8 * k, n), 0.09, C.key);
  p.line(circle(0, 0, 1.8 * k, n), 0.2, 0.14, C.line, true);
  for (const side of [-1, 1]) basket(p.move(side * a, 0, side > 0 ? Math.PI : 0), k, compact);
}

/** A basket on the edge of a court, with the lines in front of it. */
function basket(q, k, compact) {
  q.flat(rect(2.9 * k, 0, 5.8 * k, 4.9 * k), 0.09, C.key);
  q.line(
    [[0, -2.45 * k], [5.8 * k, -2.45 * k], [5.8 * k, 2.45 * k], [0, 2.45 * k]],
    0.2,
    0.14,
    C.line,
  );
  q.line(arc(1.6 * k, 0, 6.6 * k, -1.35, 1.35, compact ? 6 : 14), 0.2, 0.14, C.line);
  // The post stands outside the court and carries the board on an arm.
  const [post, board, middle] = [-0.9, 0.75, 1.25];
  q.box(post, 0, 0.32, 0.32, 0, 3.1, C.dark);
  if (compact) {
    q.box(board, 0, 0.14, 1.9, 2.85, 4, C.line);
    return q.box(middle, 0, 0.6, 0.6, 2.98, 3.1, C.orange);
  }
  q.box(post, 0, 0.62, 0.8, 0, 1.7, C.key);
  q.bar([post, 3, 0], [board - 0.1, 3.6, 0], 0.2, C.dark);
  q.bar([post, 2.3, 0], [board - 0.1, 3.05, 0], 0.12, C.dark);
  q.box(board, 0, 0.08, 1.86, 2.88, 4, C.line);
  // Its frame, and the square above the ring that one aims at.
  for (const [v, w, low, high] of [[0, 1.94, 2.84, 2.94], [0, 1.94, 3.94, 4.04], [-0.93, 0.1, 2.9, 4], [0.93, 0.1, 2.9, 4]])
    q.box(board + 0.02, v, 0.12, w, low, high, C.dark);
  for (const [v, w, low, high] of [[0, 0.66, 3.1, 3.16], [0, 0.66, 3.5, 3.56], [-0.3, 0.06, 3.1, 3.56], [0.3, 0.06, 3.1, 3.56]])
    q.box(board + 0.05, v, 0.02, w, low, high, C.orange);
  q.box((board + middle - 0.28) / 2, 0, middle - 0.28 - board, 0.16, 3, 3.08, C.orange);
  // Open in the middle, with the net hanging from it.
  const ring = circle(middle, 0, 0.3, 8),
    low = circle(middle, 0, 0.19, 8);
  ring.forEach(([u, v], i) => {
    const [s, t] = ring[(i + 1) % 8],
      [a, b] = low[(i + 1) % 8];
    q.bar([u, 3.05, v], [s, 3.05, t], 0.07, C.orange);
    q.bar([u, 3.03, v], [a, 2.6, b], 0.025, C.line);
    q.bar([s, 3.03, t], [low[i][0], 2.6, low[i][1]], 0.025, C.line);
  });
}

/** A tennis court on `L` by `W` metres of the ground at `place`. */
function tennis(p, L, W, compact, place) {
  const k = Math.min(1, (L - 0.4) / 23.8, (W - 0.4) / 11),
    [a, b, single, service] = [11.9, 5.5, 4.1, 6.4].map((n) => n * k),
    clay = ofClay(place);
  if (clay) p.flat(rect(0, 0, Math.min(L, 2 * a + 5), Math.min(W, 2 * b + 1)), 0.05, C.trodden);
  else p.flat(rect(0, 0, Math.min(L, 2 * a + 1), Math.min(W, 2 * b + 1)), 0.05, C.court);
  p.line(rect(0, 0, 2 * a, 2 * b), 0.2, 0.14, C.line, true);
  for (const side of [-1, 1]) {
    p.line([[-a, side * single], [a, side * single]], 0.2, 0.14, C.line);
    if (!compact) p.line([[side * service, -single], [side * service, single]], 0.2, 0.14, C.line);
  }
  if (!compact) p.line([[-service, 0], [service, 0]], 0.2, 0.14, C.line);
  p.box(0, 0, 0.12, 2 * b + 0.4, 0, 1, C.steel, C.line);
}

/** A court with a high net: for badminton, volleyball or foot volleyball, or none in particular. */
function netCourt(p, L, W, compact, place, sport) {
  const [length, width] = COURTS[sport]?.size ?? [16, 8],
    k = Math.min(1, (L - 0.4) / length, (W - 0.4) / width),
    [a, b] = [(length * k) / 2, (width * k) / 2];
  p.flat(rect(0, 0, Math.min(L, 2 * a + 1), Math.min(W, 2 * b + 1)), 0.05, C.court);
  p.line(rect(0, 0, 2 * a, 2 * b), 0.2, 0.14, C.line, true);
  // The lines for a serve in badminton, and for an attack in volleyball.
  const line = sport === "badminton" ? 2 : sport === "volleyball" ? 3 : 0;
  if (line) for (const side of [-1, 1]) p.line([[side * line * k, -b], [side * line * k, b]], 0.18, 0.14, C.line);
  if (sport === "badminton" && !compact)
    for (const side of [-1, 1]) p.line([[side * line * k, 0], [side * a, 0]], 0.18, 0.14, C.line);
  p.box(0, 0, 0.1, 2 * b, 0.7, sport === "volleyball" ? 2.4 : 1.5, C.steel, C.line);
  for (const v of [-b, b]) p.box(0, v, 0.16, 0.16, 0, sport === "volleyball" ? 2.5 : 1.55, C.dark); // posts of the net
}
/** Three low gates, and the pole in the middle that ends the game. */
function gateball(p, L, W) {
  p.line(rect(0, 0, L, W), 0.25, 0.14, C.line, true);
  for (const [u, v, turn] of [[-0.3, 0.27, 0], [0.08, -0.32, Math.PI / 2], [0.32, 0.12, 0]]) {
    const q = p.move(u * L, v * W, turn);
    for (const side of [-0.45, 0.45]) q.box(0, side, 0.08, 0.08, 0, 0.6, C.orange);
    q.box(0, 0, 0.08, 0.98, 0.54, 0.62, C.orange);
  }
  p.box(0, 0, 0.12, 0.12, 0, 0.9, C.yellow);
}
/** Ramps at both ends of a slab, and between them a table to jump over and a rail to slide on. */
function skate(p, L, W, compact) {
  if (L < 14 || W < 7) return;
  const half = Math.min(5, W / 2 - 1.2),
    high = 1.7,
    bend = compact ? [[0, 0], [1, 1]] : [[0, 0], [0.45, 0.13], [0.8, 0.48], [1, 1]];
  /** A ramp that rises towards +u, from `u` on and `run` long, with its sides closed. */
  const ramp = (q, u, run, tall, wide, steps, color) => {
    const at = steps.map(([s, h]) => [u + s * run, h * tall]);
    for (let i = 1; i < at.length; i++) {
      const [[a, g], [b, h]] = [at[i - 1], at[i]];
      q.slope([[a, g, -wide], [b, h, -wide], [b, h, wide], [a, g, wide]], color);
    }
    for (const v of [-wide, wide]) for (const under of [false, true]) q.slope([[u + run, 0, v], ...at.map(([m, h]) => [m, h, v])], C.steel, under);
  };
  for (const turn of [0, Math.PI]) {
    const q = p.move(0, 0, turn);
    ramp(q, L / 2 - 4.4, 2.6, high, half, bend, C.stone);
    q.box(L / 2 - 1.2, 0, 1.2, 2 * half, 0, high, C.steel, C.apron);
    if (!compact) for (const h of [0.55, 1]) q.box(L / 2 - 0.65, 0, 0.07, 2 * half, high + h - 0.07, high + h, C.dark);
    if (!compact) for (const v of [-half, 0, half]) q.box(L / 2 - 0.65, v * 0.98, 0.09, 0.09, high, high + 1, C.dark);
    ramp(q, -3.4, 2.2, 0.8, 1.6, [[0, 0], [1, 1]], C.key);
  }
  p.box(0, 0, 2.4, 3.2, 0, 0.8, C.steel, C.stone);
  p.box(0, half * 0.8, 5, 0.12, 0.42, 0.52, C.yellow);
  for (const u of [-2.2, 2.2]) p.box(u, half * 0.8, 0.1, 0.1, 0, 0.45, C.dark);
  p.line(circle(0, 0, Math.min(5.4, W / 2 - 0.8), compact ? 10 : 20), 0.3, 0.14, C.key, true);
}
/** The fence that keeps the balls in, all around `L` by `W` metres. */
function fence(p, L, W) {
  const height = 3.4;
  for (const [l, across, turn] of [[L, W, 0], [W, L, Math.PI / 2]])
    for (const side of [-1, 1]) {
      const q = p.move(turn ? (side * across) / 2 : 0, turn ? 0 : (side * across) / 2, turn),
        n = Math.max(1, Math.round(l / 9));
      for (const h of [1.7, height]) q.box(0, 0, l, 0.07, h - 0.08, h, C.mesh);
      for (let i = 0; i < n; i++) q.box((i / n - 0.5) * l, 0, 0.12, 0.12, 0, height, C.mesh);
    }
}
function baseball(p, L, W, compact) {
  // Home plate in one corner; the infield fans out towards the other.
  const reach = Math.min(L, W) - 9,
    base = Math.min(27.4, reach * 0.5);
  const q = p.move(-L / 2 + 7, -W / 2 + 7);
  const n = compact ? 6 : 14;
  q.flat([[-2.5, -2.5], ...arc(0, 0, base * 1.42, -0.06, Math.PI / 2 + 0.06, n)], 0.05, C.sand);
  q.flat(rect(base / 2, base / 2, base * 0.76, base * 0.76), 0.09, C.grass);
  q.line([[reach, 0], [0, 0], [0, reach]], 0.3, 0.14, C.line);
  q.line(arc(0, 0, reach, 0, Math.PI / 2, n), 0.3, 0.14, C.line);
  q.flat(circle(base / 2, base / 2, 2.4, 8), 0.12, C.sand);
  for (const [u, v] of [[0, 0], [base, 0], [base, base], [0, base]])
    q.flat(rect(u, v, 1, 1), 0.2, C.line);
  q.bar([-4.5, 2.6, 5], [5, 2.6, -4.5], 0.25, C.steel);
  for (const [u, v] of [[-4.5, 5], [5, -4.5]]) q.box(u, v, 0.3, 0.3, 0, 5, C.steel);
}

/** A timber pavilion with a tiled, two-stage roof and a lantern. */
function pavilion(p, sides, compact) {
  const r = 3.5;
  const posts = circle(0, 0, r * 0.82, compact ? 4 : sides);
  p.box(0, 0, 4.6, 4.6, 0, 0.5, C.stone, C.wood);
  for (const [u, v] of posts) p.box(u, v, 0.3, 0.3, 0, 3.1, C.pillar);
  p.roof(0, 0, r * 1.32, 2.9, 4.5, sides, C.tile);
  p.roof(0, 0, r * 0.62, 4.1, 5.9, sides, C.tile);
  p.box(0, 0, 0.35, 0.35, 5.6, 6.4, C.yellow);
  p.box(0, 0, 0.7, 0.7, 2.1, 2.7, C.glow, C.pillar, LIT);
}
/**
 * Four beds of shrubs behind a stone edging, around a basin on a paved square. `shrub(u, v, r,
 * color)` plants one, with its radius in metres.
 */
function garden(p, L, W, n, compact, shrub) {
  const w = L / 2 - 2.4,
    d = W / 2 - 2.4,
    bloom = blooms[Math.floor(n * blooms.length)];
  const [along, across] = [Math.max(2, Math.floor(w / 1.9)), 2];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j], k) => {
    const u = i * (1.4 + w / 2),
      v = j * (1.4 + d / 2);
    p.box(u, v, w, d, 0, 0.3, C.stone, C.apron);
    p.box(u, v, w - 0.6, d - 0.6, 0.2, 0.42, C.bed);
    for (let a = 0; a < along; a++)
      for (let b = 0; b < across; b++) {
        const [q, r] = [noise(n * 91 + a + k * 17, b + 3.7), noise(n * 37 + b, a + k * 11)];
        if (compact && (a + b) % 2) continue;
        // Those in bloom stand together, in the row on the walk.
        const flowers = b === (j > 0 ? 0 : 1) && q < 0.75;
        shrub(
          u + ((a + 0.5) / along - 0.5) * (w - 1) + (q - 0.5) * 0.5,
          v + ((b + 0.5) / across - 0.5) * (d - 1) + (r - 0.5) * 0.4,
          (flowers ? 0.62 : 0.78) + 0.2 * r,
          flowers ? bloom : hedges[Math.floor(q * 3)],
        );
      }
  });
  if (!compact) p.line(circle(0, 0, 2.5, 14), 0.22, 0.05, C.stone, true);
  // A round basin at the crossing.
  p.box(0, 0, 1.5, 1.5, 0, 0.7, C.stone, C.mint);
  p.box(0, 0, 0.4, 0.4, 0.7, 1.4, C.stone);
  if (compact) return;
  bench(p.move(L / 2 - 1.2, 0, -Math.PI / 2));
  lamp(p.move(1.2 - L / 2, 0));
}

// ---------------------------------------------------------------- draped surfaces
/** Cut a convex polygon in two where `side` changes its sign. */
function split(polygon, side) {
  const under = [],
    over = [];
  const sides = polygon.map((v) => {
    const d = side(v);
    return Math.abs(d) < 1e-7 ? 0 : d;
  });
  polygon.forEach((p, i) => {
    const k = (i + 1) % polygon.length,
      a = sides[i],
      b = sides[k];
    if (a <= 0) under.push(p);
    if (a >= 0) over.push(p);
    if (a * b >= 0) return;
    const cut = p.map((n, m) => n + ((polygon[k][m] - n) * a) / (a - b));
    under.push(cut);
    over.push(cut);
  });
  return [under, over];
}
/**
 * A surface of triangles KERB above the ground, with corners every `size` units from
 * (x0, z0). They are cut like those of the terrain, so on its own grid it runs parallel.
 */
function lattice(ground, x0, z0, size) {
  const nodes = new Map();
  const key = (i, j) => (i + 4096) * 8192 + j + 4096;
  const node = (i, j) => {
    const k = key(i, j);
    if (!nodes.has(k)) nodes.set(k, ground(x0 + i * size, z0 + j * size) + KERB * RISE);
    return nodes.get(k);
  };
  /** The three corners around a point with their weights. */
  function corners(x, z) {
    const i = (x - x0) / size,
      j = (z - z0) / size,
      u = Math.floor(i),
      v = Math.floor(j),
      a = i - u,
      b = j - v;
    return a + b <= 1
      ? [[u, v, 1 - a - b], [u + 1, v, a], [u, v + 1, b]]
      : [[u + 1, v + 1, a + b - 1], [u + 1, v, 1 - b], [u, v + 1, 1 - a]];
  }
  const at = (x, z) => corners(x, z).reduce((sum, [i, j, w]) => sum + node(i, j) * w, 0);
  const creases = [
    (v) => (v[0] - x0) / size,
    (v) => (v[2] - z0) / size,
    (v) => (v[0] - x0 + v[2] - z0) / size,
  ];
  return {
    at,
    /** Slopes along x and z, softened across the creases. */
    slopes: (x, z) => [
      (at(x + size / 2, z) - at(x - size / 2, z)) / size,
      (at(x, z + size / 2) - at(x, z - size / 2)) / size,
    ],
    /** Lift the triangle around a point until it reaches y there. */
    raise(x, z, y) {
      const lack = y - at(x, z);
      if (lack > 0) for (const [i, j] of corners(x, z)) nodes.set(key(i, j), node(i, j) + lack);
    },
    /** Parts of a convex polygon that each lie on one triangle. */
    pieces(polygon) {
      let parts = [polygon];
      for (const crease of creases)
        parts = parts.flatMap((part) => {
          const levels = part.map(crease),
            end = Math.max(...levels) - 1e-6,
            out = [];
          let rest = part;
          for (let k = Math.floor(Math.min(...levels) + 1e-6) + 1; k < end; k++) {
            const [under, over] = split(rest, (v) => crease(v) - k);
            if (under.length > 2) out.push(under);
            rest = over;
          }
          if (rest.length > 2) out.push(rest);
          return out;
        });
      return parts;
    },
  };
}

// ---------------------------------------------------------------- one chunk
function radical(k, base) {
  let f = 1,
    out = 0;
  for (; k > 0; k = Math.floor(k / base)) out += (f /= base) * (k % base);
  return out;
}

/**
 * Add the grounds of one chunk to its near mesh. Call it once per chunk while
 * chunk.major is still there. `ground(x, z)` is the terrain in units and `compact`
 * the smaller budget of phones. The same chunk and `focus` always give the same result.
 *
 * Returns the vertices added, the `details` of park-props.js that were drawn as a
 * list of { kind, x, z }, the `shrubs` of
 * gardens for mini-bush.js, who sits on the benches as `seated` for crowdMesh(), the number of `gates` to estates, the
 * planting beside homes as `alleys`, the numbers of lanes, paths and car parks drawn between
 * homes as `courtyards`, and `covers(x, z)`, which tells whether a point lies on one of the
 * invented plots or the car parks of the map, so that a caller can leave out trees there.
 * `fills(x, z)` does the same without those car parks, for the cars in them.
 */
export function addNeighborhood(
  batch,
  chunk,
  map,
  ground,
  compact = false,
  clearings = [...planted, ...sites.map(({ box }) => box)],
  focus = null, // { x, z } in the middle of the view: phones equip the schools there first
) {
  const NEARBY = 2; // units, 300 m
  const index = prepareNeighborhood(map);
  const bounds = [chunk.x, chunk.x + WIDE, chunk.z, chunk.z + DEEP];
  const shrubs = []; // for thicket() of mini-bush.js
  const lists = [batch.position, batch.normal, batch.color, batch.facade, batch.span, batch.index];
  const count = () => batch.position.length / 3;
  const first = count();
  let start = first; // moves on once the gates are drawn
  const cap = compact ? COMPACT_CAP : CAP;
  // The car parks of the map are painted on its ground, see aisle-parks.js.
  const painted = parksIn(map.parks ?? [], [chunk.x, chunk.z, WIDE, DEEP]).flatMap((o) => o.plots),
    taken = [...painted],
    benches = [];
  /** Whether a point lies on one of the plots from the one with the number `first` on. */
  const covers = (x, z, margin = 0.02, first = 0) =>
    taken.some(
      (t, i) =>
        i >= first &&
        Math.abs((x - t.x) * t.c + (z - t.z) * t.s) < t.a + margin &&
        Math.abs((z - t.z) * t.c - (x - t.x) * t.s) < t.b + margin,
    );
  let limit = start;
  // Each stage may use what the ones before it left over.
  const allow = (share) => (limit = start + Math.floor(cap * share));
  /** Draw something whole, or not at all when it would exceed the budget. */
  function commit(draw) {
    if (count() >= limit) return false;
    const marks = lists.map((l) => l.length),
      planted = shrubs.length;
    draw();
    if (count() <= limit) return true;
    lists.forEach((l, i) => (l.length = marks[i]));
    shrubs.length = planted;
    return false;
  }
  // Details wait until the basic equipment stands, so that they never displace it.
  const waiting = [],
    details = [],
    fittings = [];
  const later = (kind, { x, z }, props) =>
    props.forEach((draw, rank) => waiting.push({ kind, x, z, draw, rank }));
  /** The first detail of every place comes before the second of any. */
  function detail() {
    for (const { kind, x, z, draw } of waiting.splice(0).sort((a, b) => a.rank - b.rank))
      if (commit(draw)) details.push({ kind, x, z });
  }
  /** Lowest and highest ground below a plot, in units. */
  function relief(plot) {
    const nu = Math.min(14, Math.max(2, Math.ceil(plot.a / 0.03))),
      nv = Math.min(14, Math.max(2, Math.ceil(plot.b / 0.03)));
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = ((2 * i) / nu - 1) * plot.a,
          v = ((2 * j) / nv - 1) * plot.b;
        const y = ground(plot.x + u * plot.c - v * plot.s, plot.z + u * plot.s + v * plot.c);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    return { low, high };
  }
  const reserved = (box) => clearings.some((c) => overlap(c, box));
  function open(plot, area, options) {
    const box = boxOf(plot);
    if (
      box[0] < bounds[0] || box[1] > bounds[1] || box[2] < bounds[2] || box[3] > bounds[3]
    )
      return false;
    return (
      (!area || contained(plot, area)) &&
      !reserved(box) &&
      taken.every((t) => apart(plot, t, 1 / UNIT)) &&
      !blocked(index, plot, options)
    );
  }
  /** A level terrace with something on it, a round one or one with the outline of its plot. */
  function build(plot, top, steepest, draw, lift = 0.2, round = false) {
    const { low, high } = relief(plot);
    if (high - low > steepest * RISE) return false;
    const y = high + lift * RISE;
    const done = commit(() => {
      const outline = round
        ? circle(0, 0, plot.a * UNIT, compact ? 8 : 16) : rect(0, 0, 2 * plot.a * UNIT, 2 * plot.b * UNIT);
      const p = pen(batch, plot, y);
      batch.add(outline.map((q) => p.at(...q)), low - 0.02, y, (y - low) / RISE, C.stone, top, SOLID);
      draw(p);
    });
    if (done) taken.push(plot);
    return done;
  }
  /**
   * Like build(), but the surface follows the ground. Without a `top` there is none, and all
   * stands on the lawn as it is. `edge` is its outline in metres and `soft` tells that it is loose,
   * as sand is. Returns its deck when drawn.
   */
  function spread(plot, top, steepest, draw, { edge = rect(0, 0, 2 * plot.a * UNIT, 2 * plot.b * UNIT), soft } = {}) {
    const { low, high } = relief(plot);
    if (high - low > steepest * RISE) return null;
    const outline = edge.map((q) => pen(batch, plot, 0).at(...q));
    // The ground below the apron counts too. Loose ground goes without one.
    const reach = (soft ? SEAM : APRON) / UNIT,
      wide = { ...plot, a: plot.a + reach, b: plot.b + reach };
    const around = rect(0, 0, 2 * wide.a * UNIT, 2 * wide.b * UNIT).map((q) =>
      pen(batch, plot, 0).at(...q),
    );
    const deck = surfaceOf({ rings: [around], box: boxOf(wide) }, wide, null);
    const { foot, y } = deck;
    const done = commit(() => rest(deck, () => {
      const p = pen(batch, plot, y, true);
      if (top) {
        batch.add(outline, foot, y, (y - foot) / RISE, C.seam, top, SOLID);
        border(p, edge, !soft);
      }
      draw(p);
    }));
    if (!done) return null;
    taken.push(plot);
    return deck;
  }

  // Sports grounds and playgrounds of the map keep their outline and place.
  /**
   * The plane that follows the ground below a pitch: its slopes along x and z, its
   * level at the centre, just touching the highest ground, and its greatest `drop` to
   * the ground. A pitch inside another one lies on the plane of its host.
   */
  function planeOf(item, whole, below) {
    const spots = [];
    const probe = (x, z) => spots.push([x - whole.x, z - whole.z, ground(x, z)]);
    const ring = item.rings[0];
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length],
        n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 0.03));
      for (let k = 0; k < n; k++) probe(x + ((u - x) * k) / n, z + ((v - z) * k) / n);
    });
    const nu = Math.min(30, Math.max(2, Math.ceil((2 * whole.a) / 0.03))),
      nv = Math.min(30, Math.max(2, Math.ceil((2 * whole.b) / 0.03)));
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const u = ((2 * i) / nu - 1) * whole.a,
          v = ((2 * j) / nv - 1) * whole.b;
        const x = whole.x + u * whole.c - v * whole.s,
          z = whole.z + u * whole.s + v * whole.c;
        if (inside(item, x, z)) probe(x, z);
      }
    // A fold of the terrain between those samples would cut through so low a surface.
    const frame = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const u = i * whole.a,
        v = j * whole.b;
      return [whole.x + u * whole.c - v * whole.s, 0, whole.z + u * whole.s + v * whole.c];
    });
    for (const part of lattice(ground, chunk.x, chunk.z, TERRAIN).pieces(frame))
      for (const [x, , z] of part)
        if (inside(item, x + (whole.x - x) * 1e-3, z + (whole.z - z) * 1e-3)) probe(x, z);
    let gx = 0,
      gz = 0;
    if (below) ({ gx, gz } = below);
    else {
      // Least squares around the mean, no steeper than a pitch may look.
      const mean = [0, 1, 2].map((k) => spots.reduce((sum, p) => sum + p[k], 0) / spots.length);
      let xx = 0,
        xz = 0,
        zz = 0,
        xy = 0,
        zy = 0;
      for (const p of spots) {
        const [x, z, y] = p.map((k, i) => k - mean[i]);
        xx += x * x;
        xz += x * z;
        zz += z * z;
        xy += x * y;
        zy += z * y;
      }
      const det = xx * zz - xz * xz;
      if (det > 1e-12) {
        gx = (xy * zz - zy * xz) / det;
        gz = (zy * xx - xy * xz) / det;
        const k = Math.min(1, (STEEPEST * RISE * UNIT) / (Math.hypot(gx, gz) || 1));
        gx *= k;
        gz *= k;
      }
    }
    const rests = spots.map(([x, z, y]) => y - gx * x - gz * z);
    const y = below
      ? below.y + gx * (whole.x - below.whole.x) + gz * (whole.z - below.whole.z) + KERB * RISE
      : rests.reduce((a, b) => Math.max(a, b)) + KERB * RISE;
    return {
      gx,
      gz,
      y,
      drop: y - rests.reduce((a, b) => Math.min(a, b)),
      spots: spots.map(([x, z, level]) => [x + whole.x, z + whole.z, level]),
    };
  }
  /**
   * What a ground is drawn on: a plane where that stays close to the terrain, else a
   * `field` that bends with it. `drop` is the greatest edge the plane would have.
   */
  function surfaceOf(item, whole, below) {
    const { gx, gz, y, drop, spots } = planeOf(item, whole, below?.field ? null : below);
    const gapOf = (field) => spots.reduce((most, [x, z, h]) => Math.max(most, field.at(x, z) - h), 0);
    if (below?.field) {
      const { field } = below,
        level = below.y + KERB * RISE;
      return { whole, field, y: level, foot: -gapOf(field) - 0.02, drop };
    }
    if (below || drop <= EVEN * RISE) return { whole, gx, gz, y, foot: y - drop - 0.02, drop };
    let best = null;
    // The terrain's own grid fits exactly. Finer ones are for any other ground.
    for (const parts of [1, 2, 4, 8]) {
      const field = lattice(ground, chunk.x, chunk.z, TERRAIN / parts);
      for (const [x, z, h] of spots) field.raise(x, z, h + 0.75 * KERB * RISE);
      const gap = gapOf(field);
      if (!best || gap < best.gap) best = { field, gap };
      if (gap <= 1.25 * KERB * RISE) break;
    }
    return { whole, field: best.field, y: 0, foot: -best.gap - 0.02, drop };
  }
  /**
   * Draw as if level, then lay it on a field. Paint and edges are cut along the creases,
   * so they keep their distance to the surface; equipment keeps its upright lines.
   */
  function drape({ field, y }, draw) {
    const widths = [3, 3, 3, 3, 4]; // of position, normal, color, facade and span
    const marks = lists.map((l) => l.length),
      first = count();
    draw();
    const drawn = count() - first;
    const made = lists.map((l, i) => l.splice(marks[i])),
      index = made.pop();
    function vertex(i) {
      const v = [];
      widths.forEach((w, k) => {
        for (let at = (i - first) * w, n = 0; n < w; n++) v.push(made[k][at + n]);
      });
      return v;
    }
    const known = new Map(); // by a hash of what is rounded; those that share one form a chain
    const own = new Float64Array(widths.reduce((sum, w) => sum + w)); // the vertex in question
    const same = (other) => {
      for (let k = 0; k < own.length; k++) if (own[k] !== other[k]) return false;
      return true;
    };
    function put(v) {
      let hash = 0;
      for (let k = 0; k < own.length; k++) {
        own[k] = Math.round(v[k] * 1e6);
        hash = (Math.imul(hash, 31) + (own[k] | 0)) | 0;
      }
      const chain = known.get(hash);
      for (let o = chain; o; o = o.next) if (same(o.own)) return o.n;
      const n = count(),
        [x, , z] = v,
        [gx, gz] = field.slopes(x, z);
      const nx = v[3] - gx * v[4],
        nz = v[5] - gz * v[4],
        l = Math.hypot(nx, v[4], nz) || 1;
      const out = [...v];
      out[1] += field.at(x, z);
      [out[3], out[4], out[5]] = [nx / l, v[4] / l, nz / l];
      let from = 0;
      widths.forEach((w, k) => {
        for (const end = from + w; from < end; from++) lists[k].push(out[from]);
      });
      known.set(hash, { own: own.slice(), n, next: chain });
      return n;
    }
    for (let i = 0; i < index.length; i += 3) {
      const triangle = [index[i], index[i + 1], index[i + 2]].map(vertex);
      const hugs = triangle.every((v) => v[1] <= y + HUGS * RISE);
      for (const piece of hugs ? field.pieces(triangle) : [triangle]) {
        const ids = piece.map(put);
        for (let k = 2; k < ids.length; k++) batch.index.push(ids[0], ids[k - 1], ids[k]);
      }
    }
    // Bending must not cost the next court its place, so the stage may grow a little.
    const grown = Math.max(0, count() - first - drawn);
    limit = Math.max(limit, Math.min(start + Math.floor(cap * 0.6), limit + grown));
  }
  const rest = (deck, draw) => (deck.field ? drape(deck, draw) : lean(deck, draw));
  /** Draw on a deck as if it were level, then lean all of it with its plane. */
  function lean({ whole, gx = 0, gz = 0 }, draw) {
    const first = batch.position.length;
    draw();
    if (!gx && !gz) return;
    const { position, normal } = batch;
    for (let i = first; i < position.length; i += 3) {
      position[i + 1] += gx * (position[i] - whole.x) + gz * (position[i + 2] - whole.z);
      const x = normal[i] - gx * normal[i + 1],
        y = normal[i + 1],
        z = normal[i + 2] - gz * normal[i + 1],
        l = Math.hypot(x, y, z) || 1;
      normal[i] = x / l;
      normal[i + 1] = y / l;
      normal[i + 2] = z / l;
    }
  }
  /** Level, size and use of a mapped ground, or null where a model would not fit. */
  function deckOf(item) {
    if (index.decks.has(item)) return index.decks.get(item);
    index.decks.set(item, null);
    const ring = item.rings[0],
      whole = wrap(ring);
    const fit = item.pitch ? item.pitch.fit : whole && (inscribe(whole, ring) ?? fieldIn(ring, whole, 5));
    // Not by the box of the item, which has a wide margin.
    if (!fit || reserved(boxOf(fit))) return null;
    if (blocked(index, fit, { margin: -2, paths: false, sports: false })) return null;
    // A field inside a running track lies on it.
    const host = hostOf(item, fit),
      below = host && deckOf(host);
    const { low, high } = relief(whole);
    if (!below && high - low > 7 * RISE) return null;
    // The edges reach the ground even inside a track, as another chunk may own that.
    const deck = { ...surfaceOf(item, whole, below), fit };
    // On ground too uneven for it, the painted map shows the pitch without a model.
    if (item.kind === "pitch" && !below && deck.drop > WALL * RISE) return null;
    index.decks.set(item, deck);
    return deck;
  }
  function hostOf(item, { x, z }) {
    let host = null;
    if (item.kind !== "pitch") return host;
    for (const o of index.given.near(item.box))
      if (
        o !== item &&
        o.kind === "pitch" &&
        !o.pitch?.skip &&
        o.size > item.size * 1.3 &&
        // A track may be mapped as a ring, with this field in its hole.
        odd(o.rings[0], x, z) &&
        (!host || o.size < host.size)
      )
        host = o;
    return host;
  }
  const mapped = index.given.near(bounds).sort((a, b) => b.size - a.size || a.order - b.order);
  function equip(item) {
    const deck = deckOf(item);
    if (!deck) return;
    const { whole, fit, foot, y } = deck;
    // Exactly one chunk owns each of them.
    if (
      whole.x < bounds[0] || whole.x >= bounds[1] || whole.z < bounds[2] || whole.z >= bounds[3]
    )
      return;
    const L = 2 * whole.a * UNIT,
      W = 2 * whole.b * UNIT,
      l = 2 * fit.a * UNIT,
      w = 2 * fit.b * UNIT;
    const play = item.kind === "playground";
    const plan = play ? {} : item.pitch;
    if (plan.skip) return;
    const { sport } = plan;
    // The low bank around a lawn is grass, not a stone base.
    const style = play && playStyle(whole.x, whole.z),
      { tone: surface, paved } = play ? { tone: style.ground, paved: true } : groundOf(plan);
    const look = lookAt(whole.x, whole.z);
    let props = [],
      fitting;
    const extra = (q, kind, length, width, goals) => {
      props = sportProps(q, kind, length, width, look, compact);
      fitting = () => {
        for (const o of goals ?? []) hang(q, o);
        shelters(q, kind, length, width, look);
      };
    };
    const done = commit(() => rest(deck, () => {
      batch.add(item.rings[0], foot, y, (y - foot) / RISE, paved ? C.seam : C.hedge, surface, SOLID);
      const p = pen(batch, fit, y, true);
      if (paved && !hostOf(item, fit)) {
        const { x, z, c, s } = whole,
          reach = APRON / UNIT;
        const outline = item.rings[0].map(([u, v]) => [
          ((u - x) * c + (v - z) * s) * UNIT,
          ((v - z) * c - (u - x) * s) * UNIT,
        ]);
        const wide = { ...whole, a: whole.a + reach, b: whole.b + reach };
        const free = !blocked(index, wide, { margin: 0, sports: false }) && !reserved(boxOf(wide));
        border(pen(batch, whole, y, true), outline, free && !style?.soft);
        if (style?.soft) playKerb(pen(batch, whole, y, true), outline);
      }
      if (play) {
        const long = Math.min(l, 26),
          wide = Math.min(w, 14);
        if (l > 4 && w > 3) {
          playground(p, long, wide, compact, style);
          props = playgroundProps(p, long, wide, compact, style);
        }
        return;
      }
      const hosting = plan.holds.some((o) => deckOf(index.items.get(o)));
      const q = pen(batch, whole, y, true),
        marked = markGround(plan, { p, q, l, w, L, W }, compact, hosting);
      if (marked && sport === "football" && l > 80 && !compact) floodlights(p, l, w);
      if (marked) extra(...marked);
      if (marked && sport === "tennis" && !compact) props.push(() => fence(p, l, w));
    }));
    if (!done) return;
    later(play ? "playground" : sport, whole, props.map((draw) => () => rest(deck, draw)));
    if (fitting && !compact) fittings.push(() => rest(deck, fitting));
  }
  const grounds = index.grounds.near(bounds).sort((a, b) => b.size - a.size || a.order - b.order);
  const schools = grounds.filter((g) => g.kind === "school"),
    parks = grounds.filter((g) => g.kind === "park"),
    homes = grounds.filter((g) => g.kind === "residential");
  const has = (area, kind) =>
    index.given
      .near(area.box)
      .some((o) => o.kind === kind && inside(area, (o.box[0] + o.box[1]) / 2, (o.box[2] + o.box[3]) / 2));
  /** Direction of the longest real border. */
  function headingOf({ rings: [ring] }) {
    let best = [1, 0],
      longest = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l <= longest || isCut(a, b)) return;
      longest = l;
      best = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    });
    return best;
  }
  let tries = compact ? 16 : 40;
  /** The first open and fairly level spot of a size, in a fixed scatter of tries. */
  function seek(area, length, width, [c, s], steepest) {
    const [x0, x1, z0, z1] = [
      Math.max(area.box[0], bounds[0]),
      Math.min(area.box[1], bounds[1]),
      Math.max(area.box[2], bounds[2]),
      Math.min(area.box[3], bounds[3]),
    ];
    if (4 * (length / 2 / UNIT) * (width / 2 / UNIT) > area.size * 0.7) return null;
    const shift = 1 + Math.floor(noise(area.box[0] + length, area.box[2]) * 200);
    for (let k = 0; k < tries; k++) {
      const x = x0 + radical(shift + k, 2) * (x1 - x0),
        z = z0 + radical(shift + k, 3) * (z1 - z0);
      if (!inside(area, x, z)) continue;
      // Residential land often surrounds a school or a park.
      if (area.kind === "residential" && [...schools, ...parks].some((o) => inside(o, x, z)))
        continue;
      const plot =
        k % 2 ? plotAt(x, z, -s, c, length, width) : plotAt(x, z, c, s, length, width);
      if (!open(plot, area)) continue;
      const { low, high } = relief(plot);
      if (high - low <= steepest * RISE) return plot;
    }
    return null;
  }
  /** Try sizes from large to small. `draw` may return details for later, and `shape` tell the
   * tone and outline of a surface by its place. */
  function settle(kind, area, sizes, heading, top, steepest, draw, shape) {
    for (const [length, width] of sizes) {
      const plot = seek(area, length, width, heading, steepest);
      if (!plot) continue;
      let props;
      const drawn = (p) => (props = draw(p, length, width, noise(plot.x, plot.z), lookAt(plot.x, plot.z), plot)),
        draped = DRAPED.has(kind),
        own = shape?.(plot, length, width);
      const done = draped ? spread(plot, own?.top ?? top, steepest, drawn, own)
        : build(plot, top, steepest, drawn, 0.2, kind === "pavilion");
      if (done && props)
        later(kind, plot, draped ? props.map((f) => () => rest(done, f)) : props);
      return done && plot;
    }
    return false;
  }
  const addPlayground = (area, heading) =>
    settle("playground", area, [[20, 11], [14, 8]], heading, null, 2.5, (p, l, w, n, look, { x, z }) => {
      const style = playStyle(x, z);
      playground(p, l, w, compact, style);
      return playgroundProps(p, l, w, compact, style, true);
    }, ({ x, z }, l, w) => {
      const style = playStyle(x, z);
      return { top: style.ground, edge: playOutline(style, l, w, compact), soft: style.soft };
    });
  const addPavilion = (area, heading) =>
    settle("pavilion", area, [[11, 11]], heading, C.paving, 2.5, (p, l, w, n) => {
      pavilion(p, n < 0.4 ? 4 : n < 0.75 ? 6 : 8, compact);
      return pavilionProps(p, compact);
    });
  const addGarden = (area, heading) =>
    settle("garden", area, [[22, 14], [15, 11]], heading, C.paving, 2.5, (p, l, w, n) => {
      garden(p, l, w, n, compact, (u, v, r, color) => {
        const [x, z] = p.at(u, v),
          own = noise(x * 13, z * 7);
        shrubs.push([x, ground(x, z) + 0.35 * RISE, z, r / UNIT, color, own * tau, 0.9 + 0.2 * own]);
      });
      return gardenProps(p, w, compact);
    });
  function addPicnic(area, heading) {
    const plot = settle("picnic", area, [[12, 8], [8, 6]], heading, null, 2, (p, l, w, n, look) =>
      picnic(p, l, w, look, compact),
    );
    if (plot) details.push({ kind: "picnic", x: plot.x, z: plot.z });
  }

  /** The playground of a school for small children. */
  function equipSchool(area) {
    if (area.level === "u") {
      addPavilion(area, headingOf(area));
      return addPicnic(area, headingOf(area));
    }
    if (["1", "k"].includes(area.level) && !has(area, "playground")) addPlayground(area, headingOf(area));
  }
  /** Distance from the middle of the view to a ground, 0 inside it. */
  function awayFrom({ x, z }, area) {
    if (inside(area, x, z)) return 0;
    const ring = area.rings[0];
    return ring.reduce((least, [ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % ring.length],
        dx = bx - ax,
        dz = bz - az;
      const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1),
        k = Math.min(1, Math.max(0, t));
      return Math.min(least, Math.hypot(ax + k * dx - x, az + k * dz - z));
    }, Infinity);
  }
  // Apartment estates: the homes of this chunk by the land they stand on.
  const estates = new Map();
  for (const b of chunk.major ?? []) {
    if (b.type !== HOME) continue;
    const x = (b.box[0] + b.box[1]) / 2,
      z = (b.box[2] + b.box[3]) / 2;
    const area = homes.filter((o) => inside(o, x, z)).at(-1); // the smallest
    const frame = wrap(b.p);
    if (!area || !frame) continue;
    if (!estates.has(area)) estates.set(area, []);
    estates.get(area).push({ x, z, frame });
  }
  /** Where streets enter an estate, the widest first. */
  function entrances(area) {
    const found = [];
    for (const { p, w, kind, bridge, box } of chunk.roads) {
      if (bridge || (kind !== "service" && kind !== "minor") || !overlap(box, area.box)) continue;
      for (let i = 1; i < p.length; i++) {
        const [x, z] = p[i - 1],
          dx = p[i][0] - x,
          dz = p[i][1] - z,
          l = Math.hypot(dx, dz);
        if (l < 0.04) continue;
        const reach = [Math.min(x, p[i][0]), Math.max(x, p[i][0]), Math.min(z, p[i][1]), Math.max(z, p[i][1])];
        if (!overlap(reach, area.box)) continue;
        const ring = area.rings[0];
        ring.forEach((a, k) => {
          const b = ring[(k + 1) % ring.length],
            ex = b[0] - a[0],
            ez = b[1] - a[1],
            det = dx * ez - dz * ex;
          if (Math.abs(det) < 1e-9 || isCut(a, b)) return;
          const t = ((a[0] - x) * ez - (a[1] - z) * ex) / det,
            v = ((a[0] - x) * dz - (a[1] - z) * dx) / det;
          if (t < 0 || t > 1 || v < 0 || v > 1) return;
          // A few metres inside, looking along the street.
          for (const way of [1, -1]) {
            const u = t + (way * 6) / UNIT / l;
            if (u < 0 || u > 1 || !inside(area, x + dx * u, z + dz * u)) continue;
            found.push({ x: x + dx * u, z: z + dz * u, dx: (way * dx) / l, dz: (way * dz) / l, w });
            break;
          }
        });
      }
    }
    return found.sort((a, b) => b.w - a.w).slice(0, 8);
  }
  /** The gate over a street a few metres inside an estate, where its legs find room. */
  function gate({ x, z, dx, dz, w }) {
    // u runs across the street, v along it, into the estate.
    const c = dz,
      s = -dx,
      leg = legOf(w);
    const spot = (u, v, wide, deep) =>
      plotAt(x + (u * c - v * s) / UNIT, z + (u * s + v * c) / UNIT, c, s, wide, deep);
    const fits = (q) => open(q, null, { margin: -0.4, paths: false });
    const legs = [-leg, leg].map((u) => spot(u, 0, 1.1, 2.6));
    if (!legs.every(fits)) return false;
    const levels = legs.map(relief);
    const y = Math.max(...levels.map((q) => q.high), ground(x, z)),
      foot = (Math.min(...levels.map((q) => q.low)) - y) / RISE - 0.4;
    if (foot < -3) return false;
    const booth = [1, -1].find((side) => fits(spot(side * (leg + 2.7), 0, 2.7, 3.4))) ?? 0;
    const wings = [-1, 1].map((side) => {
      const out = leg + 0.55 + Math.max(booth === side ? 4.8 : 0, WING.from) + WING.length / 2,
        plot = spot(side * out, 0, WING.length, WING.deep);
      if (!fits(plot)) return null;
      const { low, high } = relief(plot);
      return high - low < 1.2 * RISE && y - low < 1.6 * RISE && high - y < 0.6 * RISE ? plot : null;
    });
    if (!commit(() => drawGate(pen(batch, { x, z, c, s }, y), { w, foot: Math.min(foot, -2), booth, wings }, compact)))
      return false;
    taken.push(...legs);
    if (compact) return true;
    if (booth) taken.push(spot(booth * (leg + 2.7), 0, 2.7, 3.4));
    taken.push(...wings.filter(Boolean));
    return true;
  }
  // The grounds of the estates that the plan names are planned as a whole, see estate-grounds.js.
  const planned = map.estates ?? [],
    quarters = [...estates].filter(([area, list]) => area.size < 9 && list.length > 2 && !planned.some((o) => o.area.rings === area.rings));
  // Gates come first and have vertices of their own: they tell where an estate begins.
  limit = start + GATE_CAP[compact ? "compact" : "desktop"];
  const mine = ({ x, z }) => x >= bounds[0] && x < bounds[1] && z >= bounds[2] && z < bounds[3];
  const gates = quarters.filter(([area]) => entrances(area).some(gate)).length + planned.flatMap((o) => o.gates).filter((o) => mine(o) && gate(o)).length;
  /** Something that stands across a way in, whose place the plan has decided. */
  function stand({ x, z, c, s }, [wide, deep], draw) {
    const plot = plotAt(x, z, c, s, wide, deep),
      { low, high } = relief(plot);
    if (commit(() => draw(pen(batch, { x, z, c, s }, high), (low - high) / RISE - 0.3))) taken.push(plot);
  }
  for (const o of (map.gates ?? []).filter(mine))
    stand({ x: o.x, z: o.z, c: o.dz, s: -o.dx }, STANDS[o.booth ? "booth" : "machine"], (p, foot) => drawParkGate(p, { booth: o.booth, foot }, compact));
  for (const { ramp, hedges } of planned) {
    if (ramp) {
      const { c, s } = ramp,
        half = STANDS.ramp[1] / 2 / UNIT,
        at = { x: ramp.x - s * half, z: ramp.z + c * half, c, s };
      if (mine(at)) stand(at, STANDS.ramp, (p, foot) => drawRamp(p.move(0, -STANDS.ramp[1] / 2), { foot }, compact));
    }
    if (!compact)
      for (const [[a, b], [e, f]] of hedges) {
        const l = Math.hypot(e - a, f - b),
          at = { x: (a + e) / 2, z: (b + f) / 2, c: (e - a) / l, s: (f - b) / l };
        if (mine(at)) stand(at, [l * UNIT, 1], (p, foot) => p.box(0, 0, l * UNIT + 0.1, 1, foot, 0.8, C.hedge));
      }
  }
  const gated = count() - first;

  // The maker has kept their ground free, and the lamps of region.js light them, so they have vertices of their own as well.
  // Each belongs to the part of the town with its middle.
  const grown = []; // the trees of these parks, as those of region.js
  function equipPocket(area) {
    const o = pocketOf(area, chunk.roads);
    if (!o || o.x < bounds[0] || o.x >= bounds[1] || o.z < bounds[2] || o.z >= bounds[3]) return;
    const [L, W] = pocketSize(o, UNIT),
      plot = plotAt(o.x, o.z, o.c, o.s, L, W);
    if (!open(plot, area, { margin: 0, tracks: false })) return;
    const n = noise(plot.x, plot.z);
    const before = count();
    let made;
    if (!spread(plot, area.elder ? trodden : pocketPaving, 5, (p) => {
      made = (area.elder ? drawElder : drawPocket)(p, L, W, n, compact);
      lamp(p.move(...made.lamp), 3.6);
    })) return;
    details.push({ kind: "pocket", x: plot.x, z: plot.z, vertices: count() - before });
    const { at } = pen(batch, plot, 0);
    growIn(plot, made, (x, z) => ground(x, z) + 0.12 * RISE);
    for (const [u, v, turn] of made.benches) {
      const [x, z] = at(u, v),
        [c, s] = turn ? [-plot.c, -plot.s] : [plot.c, plot.s],
        place = plotAt(x, z, c, s, 2, 0.8),
        y = ground(x, z);
      if (commit(() => bench(pen(batch, place, y)))) benches.push({ plot: place, y, look: noise(x * 7, z * 11) });
    }
  }
  /** What grows on a plot, the shrubs at the heights that `foot(x, z)` tells. */
  function growIn(plot, made, foot) {
    const { at } = pen(batch, plot, 0);
    for (const [u, v, r] of made.trees) {
      const [x, z] = at(u, v);
      grown.push([x, z, r / UNIT, noise(x, z), noise(plot.z, plot.x)]);
    }
    for (const [u, v, r, tone] of made.shrubs) {
      const [x, z] = at(u, v),
        own = noise(x * 13, z * 7);
      shrubs.push([x, foot(x, z), z, r / UNIT, tone, own * tau, 0.9 + 0.2 * own]);
    }
  }
  function equipCorner(area) {
    const o = cornerOf(area, chunk.roads);
    if (!o || o.x < bounds[0] || o.x >= bounds[1] || o.z < bounds[2] || o.z >= bounds[3]) return;
    const [L, W] = pocketSize(o, UNIT),
      plot = plotAt(o.x, o.z, o.c, o.s, L, W),
      before = count(),
      // Its rim is level, so it stands on the highest of its corners.
      { low, high } = relief(plot);
    // The maker has measured how far the streets are, and rounder than blocked() does.
    if (!open(plot, area, { margin: 0, roads: false })) return;
    let made;
    if (!commit(() => (made = drawCorner(pen(batch, plot, high), L, W, noise(plot.x, plot.z), (low - high) / RISE - 0.3, compact)))) return;
    taken.push(plot);
    details.push({ kind: "corner", x: plot.x, z: plot.z, vertices: count() - before });
    growIn(plot, made, () => high + made.high * RISE);
  }

  limit = count() + cap;
  for (const area of parks) if (area.size < 0.04) equipPocket(area);
  for (const area of parks) if (area.size < 0.04) equipCorner(area);
  start = count();

  // On phones the schools in the middle of the view and their yards come before the pitches of
  // the whole chunk. They search as long as on a desktop, so both find the same places.
  const equipped = new Set(); // schools and mapped grounds
  if (compact && focus) {
    const usual = tries;
    tries = 40;
    const close = schools
      .map((area) => ({ area, away: awayFrom(focus, area) }))
      .filter(({ away }) => away < NEARBY)
      .sort((a, b) => a.away - b.away);
    for (const { area } of close) {
      if (count() - start > cap * 0.3) break;
      allow(0.3);
      for (const item of mapped) {
        if (item.kind !== "pitch" || !inside(area, (item.box[0] + item.box[1]) / 2, (item.box[2] + item.box[3]) / 2)) continue;
        equip(item);
        equipped.add(item);
      }
      allow(0.5);
      equipSchool(area);
      equipped.add(area);
    }
    tries = usual;
  }
  const early = (count() - start) / cap;
  allow(Math.min(0.56, 0.3 + early));
  for (const item of mapped) if (item.kind === "pitch" && !equipped.has(item)) equip(item);
  // What the map shows comes before anything invented.
  allow(0.56);
  for (const item of mapped) if (item.kind === "playground") equip(item);

  allow(0.6);
  for (const area of schools) {
    if (count() >= limit) break;
    if (!equipped.has(area)) equipSchool(area);
  }

  allow(0.66);
  for (const area of parks) {
    if (count() >= limit) break;
    if (area.size < 0.04) continue;
    const heading = headingOf(area);
    addPavilion(area, heading);
    if (area.size > 0.12) addGarden(area, heading);
    // One for children has a playground by law, which is hardly ever mapped.
    if (area.use === "children" && !has(area, "playground")) addPlayground(area, heading);
  }
  allow(0.7);
  for (const area of parks) {
    if (count() >= limit) break;
    if (area.size > 0.06) addPicnic(area, headingOf(area));
  }
  /** Lamps and benches take turns along the footpaths of a park. */
  function furnish({ p, kind, bridge, box }) {
    if (kind !== "path" || bridge) return;
    const beside = parks.filter((o) => overlap(o.box, box));
    if (!beside.length) return;
    const step = (compact ? 64 : 27) / UNIT;
    let next = step * (0.3 + 0.5 * noise(p[0][0], p[0][1])),
      turn = 0;
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        l = Math.hypot(p[i][0] - x, p[i][1] - z);
      if (!l) continue;
      const c = (p[i][0] - x) / l,
        s = (p[i][1] - z) / l;
      for (; next < l; next += step) {
        if (count() >= limit) return;
        const side = turn & 2 ? -1 : 1, // the bench always faces the path
          seat = turn++ % 3 === 1;
        const out = 2.4 / UNIT;
        const plot = plotAt(
          x + c * next - s * side * out,
          z + s * next + c * side * out,
          c * side,
          s * side,
          seat ? 2 : 0.8,
          0.8,
        );
        if (!beside.some((o) => inside(o, plot.x, plot.z))) continue;
        if (!open(plot, null, { margin: 0.2 })) continue;
        const y = ground(plot.x, plot.z);
        if (!commit(() => (seat ? bench : lamp)(pen(batch, plot, y)))) continue;
        taken.push(plot);
        if (seat) benches.push({ plot, y, look: noise(plot.x * 7, plot.z * 11) });
      }
      next -= l;
    }
  }
  allow(0.74);
  for (const road of chunk.roads) furnish(road);
  allow(0.8);
  detail();

  allow(0.9);
  for (const [area, [{ frame }]] of quarters) {
    if (count() >= limit) break;
    const heading = [frame.c, frame.s];
    if (!has(area, "playground")) addPlayground(area, heading);
    addPavilion(area, heading);
    if (!compact) addGarden(area, heading);
  }
  allow(0.93);
  detail();
  allow(1);
  // A few people rest on the benches along the paths. Phones leave them out.
  const seated = [];
  const footing = ({ plot: { x, z, c, s }, y }) =>
    [-0.6, 0, 0.6].every((u) => {
      const at = ground(x + (u * c + FEET * s) / UNIT, z + (u * s - FEET * c) / UNIT);
      return Math.abs(at - y) < 0.12 * RISE;
    });
  if (!compact)
    for (const { plot, y, look } of chooseBenches(benches.filter(footing)))
      for (const { u, look: own } of sitters(look)) {
        const { x, z, c, s } = plot;
        seated.push({ x: x + (u * c - BACK * s) / UNIT, z: z + (u * s + BACK * c) / UNIT, y, ux: s, uz: -c, look: own, sits: true });
      }
  const yards = COURTYARD_SHARE[compact ? "compact" : "desktop"];
  allow(1 - yards);

  // Hedges, paved strips and tubs beside homes.
  const alleys = [];
  function plantAlleys() {
    const budget = ALLEY_BUDGET[compact ? "compact" : "desktop"],
      most = (batch.index.length / 3) * (1 + ALLEY_SHARE) - budget.triangles;
    const full = () =>
      alleys.length >= budget.places || batch.index.length / 3 > most || count() >= limit;
    if (full()) return;
    // Land of another use, even within a residential quarter.
    const others = map.areas.filter(
      ({ kind, box }) => !["residential", "commercial", "grass"].includes(kind) && overlap(box, bounds),
    );
    const found = [];
    for (const b of [...(chunk.major ?? []), ...(chunk.minor ?? [])]) {
      if (planned.some(({ homes: own }) => own.includes(b))) continue;
      const x = (b.box[0] + b.box[1]) / 2,
        z = (b.box[2] + b.box[3]) / 2;
      const kind = alleyKind(b, homes.some((o) => inside(o, x, z)));
      if (kind && !others.some((o) => inside(o, x, z))) found.push({ b, kind, n: noise(x, z) });
    }
    found.sort((p, q) => p.n - q.n);
    for (const { b, kind, n } of found.slice(0, budget.homes)) {
      if (full()) break;
      const frame = wrap(b.p);
      if (!frame) continue;
      for (const { x, z, c, s, length, width } of alleyPlaces(kind, frame, UNIT)) {
        const plot = plotAt(x, z, c, s, length, width);
        if (reserved(boxOf(plot, ALLEY_CLEAR.models / UNIT))) continue;
        if (others.some((o) => inside(o, x, z) || o.rings.some((r) => crosses(plot, r)))) continue;
        if (!open(plot, null, { margin: ALLEY_CLEAR.margin })) continue;
        if (onLotWays(map, plot, UNIT)) continue;
        const draw = (p) => drawAlley(p, { kind, length, width }, n, compact);
        if (!build(plot, C.paving, 0.4, draw, 0.08)) continue;
        alleys.push({ ...plot, kind });
        break;
      }
    }
  }
  plantAlleys();

  // Sharp lanes, paths and car parks between the homes, around all that stands by now.
  function paveYards() {
    const base = count(),
      room = start + cap - base;
    /** What stands near a box, for courtyard-detail.js. */
    function gather(box) {
      const solids = new Set(),
        codes = new Set();
      index.solids.some(box, (o) => {
        if (overlap(o.box, box)) solids.add(o);
      });
      index.lines.some(box, (code) => {
        codes.add(code);
      });
      return {
        solids: [...solids].map((o) => ({ box: o.box, rings: ringsOf(o) })),
        ways: [...codes].map((code) => {
          const way = index.ways[Math.floor(code / STRIDE)],
            i = code % STRIDE;
          return { way, i, a: way.p[i - 1], b: way.p[i] };
        }),
        plots: taken.filter((t) => overlap(boxOf(t), box)),
        cleared: clearings.filter((c) => overlap(c, box)),
      };
    }
    /** On residential land, or beside apartments, whose boxes reach 30 m around them. */
    function homely(x, z) {
      if (homes.some((o) => inside(o, x, z))) return true;
      const box = [x - 0.1, x + 0.1, z - 0.1, z + 0.1];
      return Boolean(
        index.solids.some(box, (o) => o.type === HOME && o.h >= 18 && overlap(o.box, box)),
      );
    }
    return addCourtyards(batch, {
      bounds, roads: chunk.roads, lots: plannedLots(map), ground, unit: UNIT, rise: RISE, compact,
      gather, homely, commit, order: noise,
      share: (k) => (limit = base + Math.floor(room * k)),
    });
  }
  const { outlines: _, ...courtyards } = paveYards();
  const vertices = count() - first;
  limit = count() + FITTINGS_CAP;
  for (const draw of fittings) commit(draw);

  return {
    /** Without those of the fittings. */
    vertices,
    fittings: count() - first - vertices,
    gates: { count: gates, vertices: gated },
    courtyards,
    details,
    shrubs,
    trees: grown,
    seated,
    alleys,
    covers: (x, z, margin) => covers(x, z, margin),
    fills: (x, z, margin) => covers(x, z, margin, painted.length),
  };
}
