import { hongKong } from "./city-style.js";
import * as T from "three";
import { regulars } from "#town/places.js";
import data from "#town/streets.json";
import { PARAPET } from "./deck-parapets.js";
import { districtThemes, themeAt } from "./district-themes.js";
import { european } from "./theme.js";
import { carOf, drawVehicle, greenLight, placeTraffic, VEHICLES } from "./lane-life.js";
import { noise } from "./region-facades.js";
import { finish, flatPieces, roadPaintSteps } from "./road-paint.js";
import { makeWalkwayHeight } from "./sidewalk-profile.js";
import { drawLamp, lampCovers, placeLamps } from "./street-lamps.js";
import { CHUNK } from "./chunk-size.js";
import { pavementOf, WIDEST } from "./road-metres.js";
import { deckLevels } from "./walk-path.js";
import { alike, crossingDepth, fullWidth, isMajor, isRamp, isStreet } from "./road-flow.js";

// Bus stops, crossings and traffic lights of the town, where maker/town.mjs has put them, and street
// lamps between them. They join the close-up mesh of a chunk, so they cost no draw call and nothing
// per frame.

const METRES = 150; // per unit
const VERTICAL = 1.65 / METRES;
const [CHUNK_W, CHUNK_D] = CHUNK;
// Lifts in units. Paint lies just above the paving of a walk, which ends at 0.00045, and
// driveways at 0.00055; on a deck, above its lane markings at 0.0015.
const PAINT_LIFT = 0.0007,
  DECK_PAINT_LIFT = 0.002,
  // The slab of a stop, above the highest ground below it. A raised pavement ends at
  // 0.00185, or at 0.002 on a walk, so the slab stands some 3 cm out of it.
  SLAB_LIFT = 0.0022;
const SPARE = 1; // metres kept free around the regional models
// Codes of the `facade` attribute, see buildingMaterial() in region.js.
const SOLID = -1,
  LIT = -3,
  DIM = -4;

const color = (hex) => new T.Color(hex);
const ink = {
  crossing: color("#ffcc36"),
  paint: color("#fbfaf5"), // as the lane paint of road-paint.js
  paving: color("#d3cdbd"),
  tactile: color("#dfa62a"), // deep enough to show on pale stone
  kerb: color("#a9a596"),
  metal: color("#46565a"),
  dark: color("#1f2d33"),
  rim: color("#eef0ea"),
  glassLow: color("#86aeb1"),
  glassHigh: color("#d3e9e7"),
  frost: color("#edf6f3"),
  wood: color("#b98455"),
  paper: color("#f6f1df"),
  row: color("#8c9a9b"),
  blue: color("#2f6f9f"),
  amber: color("#ffb347"),
  mint: color("#7fe3c0"),
  sedum: color("#83a65c"),
  solar: color("#2c4660"),
  red: color("#ff2a12"),
  green: color("#00ff8c"),
  redOff: color("#5a2320"),
  amberOff: color("#5e4a20"),
  greenOff: color("#1f4a3b"),
  granite: color("#e6e2d7"),
  trousers: color("#2b3a42"),
  skin: color("#d9a883"),
  hair: color("#3a2e28"),
};
/** Those of a stop in a European town. */
const old = { iron: color("#2c4238"), board: color("#7d5a40"), plank: color("#94704f"), roof: color("#5f7f70"), eave: color("#4d6a5d"), sign: color("#f0c419"), mark: color("#1e6b43") };
const coats = ["#c9574a", "#3f8086", "#5c6fa3", "#e0a13a", "#8a6a9c", "#f0ebdd"].map(color);
const liveries = Object.fromEntries(
  Object.values(districtThemes).map(({ id, accent, trim }) => [
    id,
    { accent: color(accent), trim: color(trim) },
  ]),
);

/* ---------- Scenery of the districts ---------- */

// Small props on the paving of a stop, beside its shelter: +1 is the bay on the
// right, -1 the one behind the route pole. Metres from the middle of the bay, along
// the kerb and toward the road, then half sizes and heights. A tone is an ink, or
// the accent or trim of the district. Steps are drawn in order while there is room;
// the first one has to stand on its own and fit in 24 vertices.
const crate = (s, q, long, wide, y0, y1, wall, roof = wall, kind = SOLID) => ({
  size: 20, s, q, long, wide, y0, y1, wall, roof, kind,
});
const front = (s, q, half, y0, y1, wall, kind = DIM) => ({
  size: 4, s, q, half, y0, y1, wall, kind,
});
const step = (bay, ...parts) => ({
  bay, parts,
  size: parts.reduce((sum, part) => sum + part.size, 0),
});
const scenery = {
  // A glass wayfinding pillar and a traveller's suitcase.
  station: [
    step(1, crate(0, 0, 0.42, 0.14, 0, 3.6, "glassHigh"), front(0, 0.2, 0.32, 0.5, 3.3, "accent", LIT)),
    step(-1, crate(0, 0, 0.3, 0.18, 0, 0.85, "accent"), crate(0, 0, 0.14, 0.06, 0.85, 1.2, "metal")),
    step(1, crate(0, 0, 0.5, 0.22, 3.6, 3.78, "trim")),
  ],
  // A map of the lakeside path, a timber seat and a bed of reeds.
  lake: [
    step(1, crate(0, 0, 0.44, 0.08, 0, 1.9, "wood"), front(0, 0.14, 0.36, 0.9, 1.75, "paper")),
    step(-1, crate(0, 0, 0.48, 0.24, 0, 0.45, "wood")),
    step(1, crate(0, -0.3, 0.46, 0.14, 0, 0.6, "kerb", "sedum")),
  ],
  // Planters in flower.
  central: [
    step(1, crate(0, 0, 0.5, 0.45, 0, 0.7, "wood", "accent")),
    step(1, crate(0, 0, 0.3, 0.27, 0.7, 1.15, "sedum", "accent")),
    step(-1, crate(0, 0, 0.36, 0.36, 0, 0.6, "trim", "sedum"), crate(0, 0, 0.2, 0.2, 0.6, 1, "accent")),
  ],
  // A grey utility cabinet with a notice, and a traffic cone.
  roadside: [
    step(1, crate(0, 0, 0.44, 0.2, 0, 1.4, "row", "metal"), front(0, 0.26, 0.2, 0.8, 1.2, "paper")),
    step(-1, crate(0, 0, 0.2, 0.2, 0, 0.06, "dark"), crate(0, 0, 0.1, 0.1, 0.06, 0.7, "accent", "rim")),
  ],
  // A food stall: counter, awning, lanterns, stools.
  nightmarket: [
    step(1, crate(0, -0.05, 0.5, 0.34, 0, 1.05, "wood", "trim"), front(0, 0.34, 0.4, 0.35, 0.9, "amber", LIT)),
    step(1, crate(0, -0.33, 0.07, 0.07, 1.05, 2.3, "metal"), crate(0, 0, 0.54, 0.5, 2.3, 2.52, "trim", "accent")),
    step(
      1,
      crate(-0.3, 0.62, 0.11, 0.11, 1.95, 2.35, "accent", "dark", LIT),
      crate(0.3, 0.62, 0.11, 0.11, 1.95, 2.35, "accent", "dark", LIT),
    ),
    step(-1, crate(-0.24, 0, 0.17, 0.17, 0, 0.5, "accent"), crate(0.24, 0, 0.17, 0.17, 0, 0.5, "trim")),
  ],
  // An information screen, a solar sensor mast and a charging post.
  campus: [
    step(1, crate(0, 0.1, 0.4, 0.12, 0, 2.4, "dark"), front(0, 0.28, 0.32, 1, 2.2, "mint", LIT)),
    step(1, crate(0, -0.35, 0.07, 0.07, 0, 4.2, "metal"), crate(0, -0.35, 0.42, 0.3, 4.2, 4.32, "trim", "solar")),
    step(-1, crate(0, 0, 0.18, 0.16, 0, 1.35, "trim", "accent"), front(0, 0.22, 0.11, 0.9, 1.2, "mint", LIT)),
  ],
  // A notice board of the market, and crates of produce.
  market: [
    step(1, crate(0, 0, 0.46, 0.08, 0, 1.9, "metal"), front(0, 0.14, 0.38, 0.9, 1.75, "paper")),
    step(-1, crate(-0.24, 0, 0.21, 0.3, 0, 0.6, "wood", "accent"), crate(0.24, 0, 0.21, 0.3, 0, 0.45, "wood", "amber")),
  ],
  // A letter box and a place to rest.
  local: [
    step(1, crate(0, 0, 0.28, 0.22, 0, 1.3, "post"), front(0, 0.28, 0.18, 0.9, 1.02, "paper")),
    step(-1, crate(0, 0, 0.48, 0.24, 0, 0.45, "wood")),
    step(-1, crate(0, -0.3, 0.48, 0.06, 0.45, 0.95, "accent")),
  ],
};
ink.post = color("#c8402f");

/* ---------- The road network ---------- */

/** The point of a segment closest to x, z. `lateral` is positive on its right. */
function footOn({ a, ux, uz, l }, x, z) {
  const dx = x - a[0],
    dz = z - a[1];
  const t = Math.max(0, Math.min(l, dx * ux + dz * uz));
  const fx = a[0] + ux * t,
    fz = a[1] + uz * t;
  return { x: fx, z: fz, t, d: Math.hypot(x - fx, z - fz), lateral: dz * ux - dx * uz };
}
function inside(p, x, z) {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      odd = !odd;
  return odd;
}

/**
 * Set `miter` of every segment: how far its strips reach beyond the start and the
 * end for each metre to the right, to meet those of the next segment. Roads that
 * were cut in two on the map are joined again.
 */
function joinRoads(lines) {
  const ends = new Map();
  const key = ([x, z]) => Math.round(x * 1000) + "," + Math.round(z * 1000);
  // Directions point away from the shared point.
  const arrive = (seg, p, ux, uz) => {
    const k = key(p);
    if (ends.has(k)) ends.get(k).push({ seg, ux, uz });
    else ends.set(k, [{ seg, ux, uz }]);
  };
  for (const line of lines) {
    if (!line.length) continue;
    const first = line[0],
      last = line.at(-1);
    arrive(first, first.a, first.ux, first.uz);
    arrive(last, last.b, -last.ux, -last.uz);
  }
  /** The road that goes on from a point, for a street that arrives along ux, uz. */
  function next(seg, p, ux, uz) {
    let best = null,
      least = 0.5;
    for (const o of ends.get(key(p)) ?? []) {
      if (o.seg === seg || o.seg.kind === "rail" || Math.abs(o.seg.w - seg.w) > 3) continue;
      const straight = o.ux * ux + o.uz * uz;
      if (straight <= least) continue;
      least = straight;
      best = o;
    }
    return best;
  }
  /**
   * The same, but a street that joins at an angle does not bend its end toward a road
   * that goes on without it.
   */
  function onward(seg, p, ux, uz) {
    const o = next(seg, p, ux, uz);
    if (!o || o.ux * ux + o.uz * uz > 0.9) return o;
    return next(o.seg, p, -o.ux, -o.uz)?.seg === seg ? o : null;
  }
  /** Of the bisector between a segment and the direction before or after it. */
  const slope = (seg, vx, vz) => {
    const along = 1 + seg.ux * vx + seg.uz * vz;
    return along < 0.4 ? 0 : -(vz * seg.ux - vx * seg.uz) / along;
  };
  for (const line of lines)
    line.forEach((seg, k) => {
      const before = line[k - 1] ?? onward(seg, seg.a, -seg.ux, -seg.uz),
        after = line[k + 1] ?? onward(seg, seg.b, seg.ux, seg.uz);
      const turn = line[k - 1] ? 1 : -1; // other roads point away from the start
      seg.miter = [
        before ? slope(seg, turn * before.ux, turn * before.uz) : 0,
        after ? slope(seg, after.ux, after.uz) : 0,
      ];
    });
}

/**
 * Count the metres of a road on from the one that it continues, so that the dashes between its
 * lanes keep their rhythm where the map changes to another number, to a deck or to a cutting.
 */
function countOn(lines) {
  const key = ([x, z]) => Math.round(x * 1000) + "," + Math.round(z * 1000),
    starts = new Map(),
    next = new Map(),
    known = new Set(); // those that go on from another one
  for (const line of lines)
    if (line.length) {
      const k = key(line[0].a);
      if (starts.has(k)) starts.get(k).push(line);
      else starts.set(k, [line]);
    }
  for (const line of lines) {
    const last = line.at(-1);
    if (!last) continue;
    let best = null,
      least = 0.9;
    for (const other of starts.get(key(last.b)) ?? []) {
      const [o] = other,
        straight = o.ux * last.ux + o.uz * last.uz;
      if (other === line || known.has(other) || !alike(o, last) || straight <= least) continue;
      best = other;
      least = straight;
    }
    if (!best) continue;
    next.set(line, best);
    known.add(best);
  }
  for (const first of lines) {
    if (known.has(first) || !next.has(first)) continue;
    let from = 0;
    for (let line = first; line; line = next.get(line)) {
      for (const seg of line) seg.dashes += from;
      from = line.at(-1).dashes + line.at(-1).l * METRES;
    }
  }
}

/**
 * Roads and buildings in cells of one unit. `occupied(x, z, metres)` tells where the
 * regional models stand, which the buildings of the map do not show.
 */
export function createStreetIndex(map, ground, occupied = () => false) {
  const roads = new Map(),
    houses = new Map(),
    waters = new Map(),
    lines = new Map(); // the segments of every road
  const key = (i, j) => (i + 1024) * 4096 + j + 1024;
  function put(cells, item, x0, x1, z0, z1) {
    for (let i = Math.floor(x0); i <= Math.floor(x1); i++)
      for (let j = Math.floor(z0); j <= Math.floor(z1); j++) {
        const k = key(i, j);
        if (cells.has(k)) cells.get(k).push(item);
        else cells.set(k, [item]);
      }
  }
  for (const road of map.roads) {
    const { p, w, kind } = road;
    if (kind === "path" || kind === "runway") continue;
    const levels = deckLevels(road, ground),
      line = [];
    let from = 0;
    lines.set(road, line);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l) continue;
      const seg = {
        a, b, l, kind, line, road,
        // Where a street narrows, `w` is the mean of the widths at both `ends`.
        w: road.widths ? (road.widths[i - 1] + road.widths[i]) / 2 : w,
        ends: road.widths ? [road.widths[i - 1], road.widths[i]] : [w, w],
        major: isMajor(road), ramp: isRamp(road), flow: road.flow,
        rank: lines.size,
        from, // metres from the start of the road
        dashes: from, // the same from where its lane lines begin, see countOn()
        k: line.length,
        ux: (b[0] - a[0]) / l,
        uz: (b[1] - a[1]) / l,
        deck: levels && [levels[i - 1], levels[i]],
        banks: levels && road.banks ? [road.banks[i - 1], road.banks[i]] : null,
      };
      line.push(seg);
      from += l * METRES;
      put(roads, seg, Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]));
    }
  }
  joinRoads([...lines.values()]);
  countOn([...lines.values()]);
  for (const { p } of map.buildings ?? []) {
    const xs = p.map((q) => q[0]),
      zs = p.map((q) => q[1]);
    const box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    put(houses, { p, box }, ...box);
  }

  for (const { kind, rings } of map.areas ?? []) {
    if (kind !== "water") continue;
    const xs = rings[0].map((q) => q[0]),
      zs = rings[0].map((q) => q[1]);
    const covers = (x, z) => rings.reduce((odd, ring) => odd !== inside(ring, x, z), false);
    put(waters, covers, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs));
  }
  for (const { p, w } of map.streams ?? [])
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        half = w / 2 / METRES;
      if (!l) continue;
      const seg = { a, b, l, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l };
      put(waters, (x, z) => footOn(seg, x, z).d < half,
        Math.min(a[0], b[0]) - half, Math.max(a[0], b[0]) + half, Math.min(a[1], b[1]) - half, Math.max(a[1], b[1]) + half);
    }
  /** Whether a point lies in a river, lake or stream. */
  const wet = (x, z) => (waters.get(key(Math.floor(x), Math.floor(z))) ?? []).some((covers) => covers(x, z));

  // Metres from a place within which every road lies whose carriageway, pavement or parapet may reach it.
  const across = Math.max(0, ...[...lines.values()].flat().map(({ w }) => w)) / 2 + WIDEST + 1.5;
  let look = 0; // counts the calls of near(), to tell which segments it has seen
  /** Segments within `metres` of a point, each with its closest point. */
  function near(x, z, metres) {
    const r = metres / METRES,
      hits = [];
    look++;
    for (let i = Math.floor(x - r); i <= Math.floor(x + r); i++)
      for (let j = Math.floor(z - r); j <= Math.floor(z + r); j++)
        for (const seg of roads.get(key(i, j)) ?? []) {
          if (seg.seen === look) continue;
          seg.seen = look;
          // Most segments of a cell are too far away for a closer look.
          const dx = x - seg.a[0],
            dz = z - seg.a[1],
            along = dx * seg.ux + dz * seg.uz;
          if (along < -r || along > seg.l + r || Math.abs(dz * seg.ux - dx * seg.uz) > r + 1e-9) continue;
          const foot = footOn(seg, x, z);
          if (foot.d <= r) hits.push({ seg, foot });
        }
    return hits;
  }
  /** The street with the lowest score(segment, distance in metres), or null. */
  function pick(x, z, metres, score) {
    let best = null,
      least = Infinity;
    for (const hit of near(x, z, metres)) {
      if (hit.seg.kind === "rail") continue;
      const value = score(hit.seg, hit.foot.d * METRES);
      if (value >= least) continue;
      least = value;
      best = hit;
    }
    return best;
  }
  /** Whether a point lies in a building of the map or on a regional model. */
  const built = (x, z, metres = 0) =>
    // Its box first, as a cell of a town has dozens of them and ways ask for each of their steps.
    (houses.get(key(Math.floor(x), Math.floor(z))) ?? []).some(({ p, box: b }) => x >= b[0] && x <= b[1] && z >= b[2] && z <= b[3] && inside(p, x, z)) ||
    occupied(x, z, metres);
  /** Whether a building of the map stands within so many metres of a point. */
  function settled(x, z, metres) {
    const far = metres / METRES;
    for (let i = Math.floor(x - far); i <= Math.floor(x + far); i++)
      for (let j = Math.floor(z - far); j <= Math.floor(z + far); j++)
        if ((houses.get(key(i, j)) ?? []).some(({ box: [x0, x1, z0, z1] }) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < far)) return true;
    return false;
  }
  /** How much is in the way at a point: 0 is free, driveways count little. */
  function blocked(x, z, deck = false) {
    let sum = 0;
    for (const { seg, foot } of near(x, z, across))
      if ((!deck || seg.deck) && foot.d * METRES < seg.w / 2 + (seg.deck && !deck ? PARAPET + (seg.road.walks ?? 0) : 0.1))
        sum = Math.max(sum, seg.kind === "service" ? 0.25 : 1);
    if (!deck && built(x, z, SPARE)) sum += 1;
    return sum;
  }
  /**
   * The other carriageway of a divided road. Traffic keeps right, so the twin is on
   * its left: `travel` is 1 along the segment and -1 against it. A one-way street is `alone`.
   */
  function twin(seg, x, z) {
    if (!seg.major) return null;
    const { flow } = seg;
    if (flow && !flow.oneway) return null;
    let best = null;
    for (const { seg: other, foot } of near(x, z, 32)) {
      if (other.line === seg.line || !alike(other, seg)) continue;
      const along = seg.ux * other.ux + seg.uz * other.uz;
      if (Math.abs(along) < 0.97) continue;
      // Where directions are known, neither a bus lane beside nor a road of its own counts.
      if (flow && other.flow && (flow.bus !== other.flow.bus || along * flow.oneway * other.flow.oneway >= 0))
        continue;
      const lateral = footOn(seg, foot.x, foot.z).lateral * METRES,
        gap = Math.abs(lateral);
      if (gap < (flow ? 3 : 5) || Math.abs(foot.d * METRES - gap) > 1.5) continue;
      if (flow && lateral * flow.oneway > 0) continue;
      if (!best || gap < best.gap) best = { gap, travel: lateral < 0 ? 1 : -1 };
    }
    // One-way without another carriageway: lanes in one direction and two pavements.
    if (flow && !best) return { gap: Infinity, travel: flow.oneway, alone: true };
    return best;
  }
  /** Whether a street of some size crosses a segment's direction at a point. */
  const crossed = (seg, x, z) =>
    near(x, z, across).some(
      ({ seg: o, foot }) =>
        isStreet(o) &&
        o.kind !== "rail" &&
        Math.abs(seg.ux * o.ux + seg.uz * o.uz) < 0.8 &&
        foot.d * METRES < o.w / 2 + 3,
    );
  /** Height of the road surface: the deck of a bridge, or the ground. */
  function surface(seg, x, z) {
    if (!seg?.deck) return ground(x, z);
    const [from, to] = seg.deck,
      t = footOn(seg, x, z).t / seg.l,
      y = from + (to - from) * t;
    if (!seg.banks) return y;
    const [a, b] = seg.banks;
    return y + (a + (b - a) * t) * ((z - seg.a[1]) * seg.ux - (x - seg.a[0]) * seg.uz) + (seg.road.warp?.(x, z) ?? 0);
  }
  /** The same for a point that may lie beyond the ends of a segment of a deck. */
  function deckAt(seg, x, z) {
    let best = seg,
      least = Infinity;
    for (const o of seg.line) {
      const { d } = footOn(o, x, z);
      if (d >= least) continue;
      least = d;
      best = o;
    }
    return surface(best, x, z);
  }
  /** Segments that may enter a box in units, in the order of the map. */
  function within([x0, x1, z0, z1]) {
    const found = new Set();
    for (let i = Math.floor(x0); i <= Math.floor(x1); i++)
      for (let j = Math.floor(z0); j <= Math.floor(z1); j++)
        for (const seg of roads.get(key(i, j)) ?? []) found.add(seg);
    return [...found].sort((p, q) => p.rank - q.rank || p.k - q.k);
  }
  const segments = (road) => lines.get(road) ?? [];
  return { near, across, pick, segments, within, built, settled, occupied, wet, blocked, twin, crossed, surface, deckAt };
}

const indexes = new WeakMap();
export function indexOf(map, ground, occupied) {
  if (!indexes.has(map)) indexes.set(map, createStreetIndex(map, ground, occupied));
  return indexes.get(map);
}

/* ---------- Raised pavements ---------- */

// Units around a place in which streets and crossings shape its pavement: 40 m, as
// sidewalk-profile.js asks for.
const WALK_REACH = 40 / METRES;
// Units around a chunk, for posts and paint up to 60 m outside it. Both chunks at a
// border see all that matters there, so a pavement goes on evenly.
const CHUNK_REACH = WALK_REACH + 60 / METRES;

/** A segment as sidewalk-profile.js takes it, in metres. */
const pavedSegment = ({ road, a, b, l, w, kind, ux, uz, from, major, ramp, flow }) => ({
  road, kind, w, ux, uz, from, major, ramp, flow,
  ax: a[0] * METRES, az: a[1] * METRES, bx: b[0] * METRES, bz: b[1] * METRES,
  l: l * METRES,
});
/**
 * (x, z) => the level to stand on: the raised pavement, or the ground where there is
 * none. Decks have no raised pavement. The profile is made once for everything in
 * `box` [x0, x1, z0, z1], which has to reach WALK_REACH beyond the places asked for.
 */
export function createFooting(index, ground, crossings, box) {
  const [x0, x1, z0, z1] = box;
  const height = makeWalkwayHeight(
    index.within(box).filter(({ deck }) => !deck).map(pavedSegment),
    crossings.filter(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1),
  );
  return (x, z) => ground(x, z) + height(x, z) * VERTICAL;
}
/** The same level at a single place. */
export const footing = (index, ground, crossings, x, z) =>
  createFooting(index, ground, crossings, [
    x - WALK_REACH, x + WALK_REACH, z - WALK_REACH, z + WALK_REACH,
  ])(x, z);

/* ---------- Placement ---------- */

/** The nodes of a chunk. Every node belongs to exactly one. */
export function streetsIn(chunk, source = data) {
  const owns = ([x, z]) =>
    Math.floor((x - chunk.x) / CHUNK_W + 1e-7) === 0 &&
    Math.floor((z - chunk.z) / CHUNK_D + 1e-7) === 0;
  return {
    stops: source.stops.filter(owns),
    crossings: source.crossings.filter(owns),
    signals: source.signals.filter(owns),
  };
}

// Metres: length and depth of the shelter, and half the size of its paving.
// They stand at the kerb, so that people pass behind them: 1.3 m stay free on a pavement of 3.5 m.
const LARGE = { length: 5.4, depth: 1.5, along: 4.2, across: 0.95 },
  SMALL = { length: 3.4, depth: 1.2, along: 3.1, across: 0.75 },
  TINY = { length: 2.6, depth: 0.7, along: 2.6, across: 0.5 };
/** Metres from the middle of a stop to its route pole, towards the kerb. */
const poleOf = ({ across }) => Math.max(0.25, across - 0.45);
/** The shelters that leave room to pass on the pavement of a road, the largest first. */
const sheltersOn = (road) => (!road || pavementOf(road) === WIDEST ? [LARGE, SMALL] : pavementOf(road) > 2 ? [SMALL] : [TINY]);

/** Nine points of a stop's paving. `ex, ez` runs along the kerb. */
const pavingOf = ({ x, z, fx, fz, ex, ez, size: { along, across } }) =>
  [-1, 0, 1].flatMap((s) =>
    [-1, 0, 1].map((q) => [
      x + (ex * s * along + fx * q * across) / METRES,
      z + (ez * s * along + fz * q * across) / METRES,
    ]),
  );
/** What stands in the way of a stop, as a cost. */
function obstruction(index, stop, taken, deck = false) {
  let cost = 0;
  for (const [x, z] of pavingOf(stop)) cost += 12 * index.blocked(x, z, deck) + (!deck && index.wet(x, z) ? 6 : 0);
  for (const o of taken)
    if (Math.hypot(o.x - stop.x, o.z - stop.z) * METRES < o.size.along + stop.size.along)
      cost += 36;
  return cost;
}
const onModel = (index, stop) =>
  pavingOf(stop).some(([x, z]) => index.occupied(x, z, SPARE));

const REACH = 60; // metres that a stop may move to leave a regional model or a bridge
/**
 * The nearest verge clear of the regional models, for a stop whose real position
 * lies within one or on a bridge. Null if there is none.
 */
function nearestVerge(index, x, z, taken) {
  let best = null;
  for (const { seg, foot } of index.near(x, z, REACH)) {
    const { a, ux, uz, l, w, kind } = seg;
    if (seg.deck || kind === "rail" || kind === "motorway" || kind === "service") continue;
    const home = Math.sign(foot.lateral) || 1,
      steps = Math.max(1, Math.ceil((l * METRES) / 5));
    for (const size of sheltersOn(seg))
      for (const side of [home, -home])
        for (let i = 0; i <= steps; i++) {
          const t = (l * i) / steps,
            out = (side * (w / 2 + 0.3 + size.across)) / METRES;
          const fx = side * uz,
            fz = -side * ux;
          const stop = {
            x: a[0] + ux * t - uz * out,
            z: a[1] + uz * t + ux * out,
            fx, fz, ex: fz, ez: -fx, size, seg: null,
          };
          const moved = Math.hypot(stop.x - x, stop.z - z) * METRES;
          // Staying on the same side of the street is worth a longer way.
          stop.cost = moved + (side === home ? 0 : 20) + (seg.major && size === SMALL ? 3 : 0);
          if (moved > REACH || (best && stop.cost >= best.cost)) continue;
          // No stop on the median of a divided road.
          if ((index.twin(seg, stop.x, stop.z)?.travel ?? side) !== side) continue;
          if (onModel(index, stop)) continue;
          stop.cost += obstruction(index, stop, taken);
          if (!best || stop.cost < best.cost) best = stop;
        }
  }
  return best;
}

/**
 * Where a stop stands. It keeps its real position unless that is on a carriageway
 * or in a building; then it takes the nearest free verge on the same side. A large
 * regional model may push it further along the street, and so does a bridge, whose parapet
 * leaves no room for a stop.
 * `fx, fz` points at the road. `taken` holds the stops placed before.
 */
export function placeStop(index, x, z, taken = []) {
  const hit = index.pick(
    x, z, 45,
    (seg, d) =>
      Math.max(0, d - seg.w / 2) +
      (seg.kind === "service" ? 5 : seg.kind === "motorway" ? 8 : 0) +
      (seg.deck ? 2 : 0) +
      d * 0.01,
  );
  const seg = hit?.seg;
  let side = 1,
    lateral = 0,
    fx = 0,
    fz = 1;
  if (hit) {
    // Beyond the end of a road, the distance to that end still counts.
    lateral = hit.foot.lateral * METRES;
    side = Math.sign(lateral) || 1;
    if (Math.abs(lateral) < 1.5) side = index.twin(seg, x, z)?.travel ?? side;
    fx = side * seg.uz;
    fz = -side * seg.ux;
  }
  const deck = Boolean(seg?.deck) && hit.foot.d * METRES < seg.w / 2 + 5;
  // Along the kerb, to the right for someone looking at the shelter.
  const ex = fz,
    ez = -fx;
  let best = null;
  for (const size of sheltersOn(seg)) {
    const { across } = size;
    // How far to step back from the road, or towards it from further back on its pavement.
    const step = seg ? seg.w / 2 + 0.3 + across - side * lateral : 0,
      out = step < -WIDEST ? 0 : step;
    for (const back of [0, 2, 4.5, 8])
      for (const shift of [0, 6, -6, 12, -12]) {
        const px = x + (ex * shift - fx * (out + back)) / METRES,
          pz = z + (ez * shift - fz * (out + back)) / METRES;
        let cost = Math.hypot(shift, back) + (size === SMALL ? 3 : 0);
        if (best && cost >= best.cost) continue;
        const stop = { x: px, z: pz, fx, fz, ex, ez, size, seg: deck ? seg : null };
        cost += obstruction(index, stop, taken, deck);
        if (!best || cost < best.cost) best = { ...stop, cost };
      }
  }
  if (deck || onModel(index, best)) return nearestVerge(index, x, z, taken) ?? best;
  return best;
}

/** Follow a road for `metres` from a point on it. Null if it ends well before. */
function walk(seg, foot, dir, metres) {
  let { x, z } = foot,
    left = metres / METRES;
  for (let k = seg.k; seg.line[k]; k += dir) {
    const part = seg.line[k],
      end = dir > 0 ? part.b : part.a,
      l = Math.hypot(end[0] - x, end[1] - z);
    if (l >= left)
      return { x: x + dir * part.ux * left, z: z + dir * part.uz * left, seg: part };
    left -= l;
    [x, z] = end;
    seg = part;
  }
  return metres - left * METRES > 9 ? { x, z, seg } : null;
}

/**
 * The traffic lights of a signal node: one for each street that leads to it. `ax,
 * az` points away from the junction, at the drivers, and `rx, rz` to their right.
 */
export function placeSignals(index, x, z) {
  const middle = index.pick(x, z, 30, (seg, d) => d - seg.w * 0.1 + (seg.deck ? 1 : 0));
  if (!middle) return [];
  const { foot: centre } = middle;
  const closest = new Map(); // one segment per road
  for (const hit of index.near(centre.x, centre.z, 5)) {
    const { seg, foot } = hit;
    if (fullWidth(seg) < 6 || seg.kind === "rail" || Boolean(seg.deck) !== Boolean(middle.seg.deck)) continue;
    if (!(closest.get(seg.line)?.foot.d <= foot.d)) closest.set(seg.line, hit);
  }
  let arms = [];
  function reach(seg, ax, az) {
    const same = arms.find((o) => o.ax * ax + o.az * az > 0.9);
    if (!same) arms.push({ ax, az, seg, w: seg.w });
    else if (seg.w > same.w) Object.assign(same, { ax, az, seg, w: seg.w });
  }
  for (const { seg, foot } of closest.values())
    for (const dir of [1, -1]) {
      const end = walk(seg, foot, dir, 16);
      if (!end) continue;
      const l = Math.hypot(end.x - centre.x, end.z - centre.z);
      if (l > 0.02) reach(end.seg, (end.x - centre.x) / l, (end.z - centre.z) / l);
    }
  if (!arms.length) {
    const { seg } = middle;
    arms = [1, -1].map((dir) => ({ ax: dir * seg.ux, az: dir * seg.uz, seg, w: seg.w }));
  }
  const lights = [],
    spare = [];
  for (const arm of arms) {
    const { ax, az, seg, w } = arm;
    const wide = Math.max(
      0,
      ...arms.filter((o) => Math.abs(o.ax * ax + o.az * az) < 0.8).map((o) => o.w / 2 + 1.1),
    );
    const from = wide + 3.4,
      rx = az,
      rz = -ax;
    const other = index.twin(seg, centre.x + (ax * from) / METRES, centre.z + (az * from) / METRES);
    // One-way traffic that leaves the junction needs no light.
    if (other && other.travel * (seg.ux * ax + seg.uz * az) > 0) continue;
    const at = (d, t) => ({
      ax, az, rx, rz, seg, w,
      oneWay: Boolean(other),
      x: centre.x + (ax * d + rx * t) / METRES,
      z: centre.z + (az * d + rz * t) / METRES,
      lane: [centre.x + (ax * d) / METRES, centre.z + (az * d) / METRES],
    });
    const options = [0, 4, 9].flatMap((d) => [0.8, 3].map((t) => at(from + d, w / 2 + t)));
    const free = options.find((o) => index.blocked(o.x, o.z, Boolean(seg.deck)) < 1);
    if (free) lights.push(free);
    else spare.push(options[0]);
  }
  return lights.length ? lights : spare.slice(0, 1);
}

/** All crossings, traffic lights and bus stops of the town, as { zebras, signals: [{ node: [x, z], arms }], stops }. */
export function crossingsOf(index) {
  const zebras = [];
  for (const node of data.crossings) {
    const zebra = zebraAt(index, node, zebras);
    if (zebra) zebras.push(zebra);
  }
  const stops = [];
  for (const [x, z] of data.stops) stops.push(placeStop(index, x, z, stops));
  return { zebras, stops, signals: data.signals.map(([x, z]) => ({ node: [x, z], arms: placeSignals(index, x, z) })) };
}
/** Every lamp that streetSteps() will draw in `chunks`, [{ x, z, roads }], for the light below them. */
export function lampsOf(map, chunks, ground, compact, occupied) {
  const index = indexOf(map, ground, occupied);
  return chunks.flatMap((chunk) => {
    const { stops, signals } = streetsIn(chunk),
      placed = [],
      lights = [];
    for (const [x, z] of stops) placed.push(placeStop(index, x, z, placed));
    for (const [x, z] of signals) for (const spot of placeSignals(index, x, z)) if (!sameLight(lights, spot)) lights.push(spot);
    return placeLamps(index, chunk, [CHUNK_W, CHUNK_D], { stops: placed, lights, nodes: data, drives: map.drives }, compact);
  });
}
/** Whether one of the `lights` already serves the lane of a spot. */
const sameLight = (lights, { x, z, ax, az }) => lights.some((o) => Math.hypot(o.x - x, o.z - z) * METRES < 6 && o.ax * ax + o.az * az > 0.8);
/** The level to stand on anywhere in the town. */
export const footingOf = (index, ground, [x0, x1, z0, z1]) =>
  createFooting(index, ground, data.crossings, [x0 - WALK_REACH, x1 + WALK_REACH, z0 - WALK_REACH, z1 + WALK_REACH]);
/** Where the lamps of a traffic light hang: metres to the left of its post for red, amber and green, and their heights. */
export function lampsOfLight({ w, oneWay }) {
  const reach = 1.2 + Math.min(6, (oneWay ? w : w / 2) * 0.7);
  return { red: reach + 0.82, amber: reach, green: reach - 0.82, low: 6.08, high: 6.47, half: 0.31 };
}
/** The zebra crossing of a mapped node as { x, z, ux, uz, seg }, along the street that it leads over. */
export function zebraAt(index, [x, z], others) {
  const hit = index.pick(x, z, 12, (seg, d) => d - seg.w * 0.1 + (seg.deck ? 1 : 0));
  if (!hit) return null;
  // Kerbs, ramps, lamps and walkers all go by the mapped node, so the bars stay there too.
  const { seg, foot } = hit,
    { ux, uz } = seg;
  // Two nodes on one spot would paint their bars over each other.
  const same = (o) => Math.hypot(o.x - foot.x, o.z - foot.z) * METRES < 3 && Math.abs(o.ux * ux + o.uz * uz) > 0.9;
  return others.some(same) ? null : { x: foot.x, z: foot.z, ux, uz, seg };
}

/* ---------- Drawing ---------- */

// Vertices of one stop at each level of detail, and what all stops may use. A
// crowded chunk gets plainer shelters, never fewer.
const COST = european ? [165, 300, 535] : [160, 210, 390];
// Most vertices of a crossing, on desktop and on phones, and of a traffic light.
const CROSSING_COST = [68, 48],
  LIGHT_COST = 76;
// Vertices that furniture and vehicles may always share, on desktop and on phones.
const TACTILE_ROOM = 1.1 / METRES; // most units kept free around tactile paving
/** Most vertices of a chunk for the slopes around its stops and those who wait there. */
export const STOP_FINISH_BUDGET = { desktop: 2000, compact: 650 };
const APRON_COST = 20, // at most, for one stop
  LIP = 0.14, // metres that the bevelled kerb reaches toward the road
  RAMP = [0.9, 2.4]; // metres, shortest and longest
// Sides of the round parts of a figure, and the most figures of a chunk.
const FIGURE = {
  desktop: { sides: 6, most: 6 },
  compact: { sides: 5, most: 2 },
};
const REGULARS = new Map(regulars); // who always waits at some stops
/** Who waits at a stop. Most are empty, and the same every time. */
function waitingAt([x, z, id]) {
  if (REGULARS.has(id)) return REGULARS.get(id);
  if (noise(z, x) > 0.25) return [];
  const n = noise(x, z);
  return n < 0.4 ? ["seated"] : n < 0.8 ? ["standing"] : ["seated", "standing"];
}

/** Units. Nothing on a pavement reaches further than this from its middle, nor does a margin. */
const COVER_CELL = 0.2;
/** Things sorted into squares of `size`: those in a square and the eight around it. */
function nearby(size) {
  const cells = new Map(),
    none = { lamps: [], tactile: [], placed: [] };
  return {
    add(kind, x, z, item) {
      const [i, j] = [Math.floor(x / size), Math.floor(z / size)];
      for (let u = i - 1; u <= i + 1; u++)
        for (let v = j - 1; v <= j + 1; v++) {
          const key = u * 65536 + v;
          if (!cells.has(key)) cells.set(key, { lamps: [], tactile: [], placed: [] });
          cells.get(key)[kind].push(item);
        }
    },
    at: (x, z) => cells.get(Math.floor(x / size) * 65536 + Math.floor(z / size)) ?? none,
  };
}

export function stopDetail(count, compact) {
  const most = compact ? 6500 : 24000;
  for (let level = compact ? 1 : 2; level > 0; level--)
    if (count * COST[level] <= most) return level;
  return 0;
}

/**
 * Add the street furniture of a chunk to its close-up `batch` (Prisms in
 * region.js). `occupied` is that of the regional models. Returns what was drawn, with
 * the vehicles of lane-life.js counted in `traffic`, the vertices taken from ROAD_BUDGET as
 * `paint` (lane markings and kerbs), those of the street lamps as
 * `lampVertices`, those of the slopes and figures at stops as `finishVertices`, and
 * `covered(x, z, margin)`, which tells whether a point lies on the paving of a stop, on
 * the ramps to it, on tactile paving or below a lamp. `posts` lists what a walker cannot pass: lamps and
 * poles with a `radius`, shelters as boxes with half sizes, all in metres.
 */
export const addStreets = (...args) => finish(streetSteps(...args));
/** The same as a generator, which yields wherever the rest may wait for the next frame. */
export function* streetSteps(batch, chunk, map, ground, compact = false, occupied) {
  const index = indexOf(map, ground, occupied);
  const { stops, crossings, signals } = streetsIn(chunk);
  const level = stopDetail(stops.length, compact);
  // The crossings of the whole map are looked through once, not for every post.
  const box = [
    chunk.x - CHUNK_REACH, chunk.x + CHUNK_W + CHUNK_REACH,
    chunk.z - CHUNK_REACH, chunk.z + CHUNK_D + CHUNK_REACH,
  ];
  const zebrasNear = data.crossings.filter(
    ([x, z]) => x > box[0] && x < box[1] && z > box[2] && z < box[3],
  );
  const standing = createFooting(index, ground, zebrasNear, box);

  function quad(corners, nx, ny, nz, low, high, kind) {
    const [first] = corners.map(([x, y, z], i) =>
      batch.push(x, y, z, nx, ny, nz, i < 2 ? low : high, 0, 0, kind),
    );
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  /** An upright sheet around x, z that faces nx, nz. `half` is in metres. */
  function sheet(x, z, nx, nz, half, y0, y1, low, kind = SOLID, high = low) {
    const dx = (nz * half) / METRES,
      dz = (-nx * half) / METRES;
    quad(
      [[x - dx, y0, z - dz], [x + dx, y0, z + dz], [x + dx, y1, z + dz], [x - dx, y1, z - dz]],
      nx, 0, nz, low, high, kind,
    );
  }
  /** A level sheet; ux, uz is its first axis. Halves are in metres. */
  function plate(x, y, z, ux, uz, long, wide, tone, up = 1, kind = SOLID) {
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([s, t]) => [
      x + (ux * s * long - uz * t * wide) / METRES,
      y,
      z + (uz * s * long + ux * t * wide) / METRES,
    ]);
    quad(up > 0 ? corners : corners.reverse(), 0, up, 0, tone, tone, kind);
  }
  function block(x, z, ux, uz, long, wide, y0, y1, wall, roof = wall, kind = SOLID) {
    batch.add(
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [
        x + (ux * s * long - uz * t * wide) / METRES,
        z + (uz * s * long + ux * t * wide) / METRES,
      ]),
      y0, y1, (y1 - y0) / VERTICAL, wall, roof, kind,
    );
  }
  /**
   * How far a level comes through the two triangles of a sheet, 0 if nowhere. Between the
   * edges of the terrain's triangles everything is flat, so their corners decide.
   * `curved` also looks along the edges, for ramps and decks.
   */
  function burial(corners, level, curved) {
    let most = 0;
    for (const [p, q, r] of [[0, 1, 2], [0, 2, 3]].map((n) => n.map((i) => corners[i]))) {
      const ux = q[0] - p[0],
        uz = q[2] - p[2],
        vx = r[0] - p[0],
        vz = r[2] - p[2],
        area = ux * vz - uz * vx;
      const points = flatPieces([p, q, r].map(([x, , z]) => [x, z]), ground).flat();
      if (curved)
        for (const [from, to] of [[p, q], [q, r], [r, p]])
          for (const t of [0.25, 0.5, 0.75])
            points.push([from[0] + (to[0] - from[0]) * t, from[2] + (to[2] - from[2]) * t]);
      for (const [x, z] of points) {
        const dx = x - p[0],
          dz = z - p[2];
        const y =
          p[1] +
          ((q[1] - p[1]) * (dx * vz - dz * vx) + (r[1] - p[1]) * (dz * ux - dx * uz)) / area;
        most = Math.max(most, level(x, z) - y);
      }
    }
    return most;
  }
  let spare = 0; // vertices that the crossing being painted may still add for cuts
  /**
   * Paint on the road, s metres along ux, uz and t to its right, just above the
   * carriageway, the deck of a bridge or, if `beside`, the raised pavement. It is cut
   * where the terrain bends. Without vertices for that, and on curves, it is raised by
   * what would come through. Where a building or a model stands on the mapped road,
   * there is no paint.
   */
  function stripe({ x, z, ux, uz, seg }, s0, s1, t0, t1, tone = ink.paint, beside = false) {
    const at = (s, t) => [x + (ux * s - uz * t) / METRES, z + (uz * s + ux * t) / METRES];
    const outline = [at(s0, t1), at(s1, t1), at(s1, t0), at(s0, t0)],
      middle = at((s0 + s1) / 2, (t0 + t1) / 2);
    const deck = Boolean(seg?.deck);
    if (!deck && [middle, ...outline].some((q) => index.built(...q))) return;
    const level = deck ? (px, pz) => index.deckAt(seg, px, pz) : beside ? standing : ground,
      lift = deck ? DECK_PAINT_LIFT : PAINT_LIFT;
    const place = (p, more) => p.map(([px, pz]) => [px, level(px, pz) + more, pz]);
    const curved = deck || (beside && outline.some((q) => standing(...q) > ground(...q)));
    if (!curved) {
      const pieces = flatPieces(outline, level),
        extra = pieces.reduce((sum, p) => sum + p.length, 0) - 4;
      if (extra <= spare) {
        spare -= extra;
        for (const p of pieces) {
          const [first] = place(p, lift).map((q) => batch.push(...q, 0, 1, 0, tone, 0, 0, DIM));
          for (let i = 2; i < p.length; i++) batch.index.push(first, first + i - 1, first + i);
        }
        return;
      }
    }
    const more = lift + burial(place(outline, 0), level, curved);
    quad(place(outline, more), 0, 1, 0, tone, tone, DIM);
  }

  /* Bus stops */
  function shelter(stop, node) {
    const { x, z, fx, fz, ex, ez, size, seg } = stop;
    const { length, depth, along, across } = size;
    // s metres along the kerb, q metres toward the road.
    const at = (s, q) => [x + (ex * s + fx * q) / METRES, z + (ez * s + fz * q) / METRES];
    let low = Infinity,
      high = -Infinity;
    // The terrain is flat between the edges of its triangles, so the corners of these
    // pieces hold its highest point. A deck bends elsewhere and is looked at all along.
    const outline = [at(-along, across), at(along, across), at(along, -across), at(-along, -across)];
    const under = seg
      ? [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].flatMap((s) =>
          [-1, 0, 1].map((q) => at(s * along, q * across)),
        )
      : [...outline, ...flatPieces(outline, ground).flat()];
    for (const p of under) {
      const y = index.surface(seg, ...p);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    // The highest point decides, so that no part of the stop is buried.
    const floor = high + SLAB_LIFT;
    const up = (metres) => floor + metres * VERTICAL;
    const box = (s, q, long, wide, y0, y1, wall, roof, kind) =>
      block(...at(s, q), ex, ez, long, wide, up(y0), up(y1), wall, roof, kind);
    const face = (s, q, half, y0, y1, tone, kind, top) =>
      sheet(...at(s, q), fx, fz, half, up(y0), up(y1), tone, kind, top);
    const pane = (s, q, nx, nz, half) => {
      // Pale toward the sky and deeper below, as clear glass looks from outside.
      for (const way of [1, -1])
        sheet(...at(s, q), nx * way, nz * way, half, up(0.2), up(2.35), ink.glassLow, DIM, ink.glassHigh);
    };
    const half = length / 2,
      rear = -depth / 2,
      front = depth / 2;
    const look = noise(node[0], node[1]),
      theme = themeAt(x, z).id,
      { accent: roof, trim } = liveries[theme];

    block(x, z, ex, ez, along, across, low - 0.02, floor, ink.kerb, ink.paving);
    if (european) return oldStop();
    pane(0, rear, fx, fz, half);
    pane(half, 0, ex, ez, depth / 2);
    if (level) {
      for (const s of [-half, half]) {
        box(s, front - 0.1, 0.07, 0.07, 0, 2.5, ink.metal);
        if (level > 1) box(s, rear, 0.08, 0.08, 0, 2.5, ink.metal);
      }
      face(0, rear + 0.05, half, 1.02, 1.2, ink.frost, DIM);
    }
    if (level > 1) {
      sheet(...at(0, rear - 0.05), -fx, -fz, half, up(1.02), up(1.2), ink.frost, DIM);
      for (const s of [-half / 3, half / 3])
        for (const way of [1, -1])
          sheet(...at(s, rear + way * 0.06), fx * way, fz * way, 0.045, up(0.2), up(2.4), ink.metal);
    }

    // The roof has an underside, which casts its shadow.
    if (level > 1) box(0, 0, half + 0.32, front + 0.32, 2.45, 2.55, trim);
    box(0, 0, half + 0.24, front + 0.24, level > 1 ? 2.55 : 2.45, 2.72, level > 1 ? roof : trim, roof);
    plate(...raised(at(0, 0), up(2.45)), ex, ez, half + 0.24, front + 0.24, ink.rim, -1);
    // Few roofs are planted, so that the colour of the district shows.
    if (level && look * 7 % 1 < 0.25)
      plate(
        ...raised(at(0, 0), up(2.8)), ex, ez, half - 0.2, front - 0.12,
        look * 13 % 1 < 0.5 ? ink.sedum : ink.solar,
      );

    // A bench along the glass.
    const seat = half * 0.52,
      middle = half * 0.3;
    box(middle, rear + 0.42, seat, 0.23, level > 1 ? 0.4 : 0, 0.52, ink.wood);
    if (level > 1)
      for (const s of [-0.7, 0.7]) box(middle + s * seat, rear + 0.42, 0.06, 0.18, 0, 0.4, ink.metal);

    // Timetable and route map in a frame.
    const notice = -half + 0.62;
    if (level > 1) box(notice, rear + 0.16, 0.5, 0.05, 0.55, 2.1, ink.metal);
    face(notice, rear + 0.27, 0.43, 0.65, 2, ink.paper, DIM);
    face(notice, rear + 0.33, 0.43, 1.76, 2, ink.blue, DIM);
    if (level > 1)
      for (const y of [0.88, 1.14, 1.4]) face(notice, rear + 0.33, 0.33, y, y + 0.09, ink.row);

    // The arrival board hangs before the edge of the roof, clear of its shade.
    const board = half * 0.32,
      edge = front + 0.42;
    if (level) box(board, edge, 0.85, 0.09, 2.12, 2.74, ink.dark);
    else face(board, edge, 0.85, 2.12, 2.74, ink.dark);
    face(board, edge + 0.15, 0.7, 2.48, 2.62, ink.amber, LIT);
    face(board, edge + 0.15, 0.7, 2.22, 2.36, level > 1 ? ink.mint : ink.amber, LIT);

    // The route pole marks the front of the bus: traffic passes toward -s.
    const post = -half - 0.75,
      kerb = poleOf(stop.size);
    box(post, kerb, 0.06, 0.06, 0, 3.3, ink.metal);
    box(post, kerb, 0.06, 0.38, 2.4, 3.2, ink.blue);
    for (const way of [1, -1])
      sheet(...at(post + way * 0.12, kerb), ex * way, ez * way, 0.3, up(2.55), up(2.82), ink.paper, DIM);

    return told(half * 0.3, half * 0.52, -half + 0.62);

    /** What figure() and finish() want to know: the middle of the bench, half its length and the middle of the timetable. */
    function told(middle, seat, notice) {
      /** Middle of a free bay, or null where a road or a building cuts into it. */
      function bay(side) {
        const s = side * ((half + 0.32 + along) / 2),
          q = side > 0 ? 0 : 0.6 - across;
        const free = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].every(
          ([i, j]) => !index.blocked(...at(s + i * 0.54, q + j * 0.5), Boolean(seg)),
        );
        return free ? { s, q } : null;
      }
      return {
        theme, box, face, stop, node, at, up, floor,
        bench: { s: middle, q: rear + 0.42, half: seat },
        reader: { s: notice + 0.2, q: rear + 0.95 }, // in front of the timetable
        bays: { 1: bay(1), "-1": bay(-1) },
      };
    }

    /** A hut of planks and iron under a pitched roof, without anything electric. */
    function oldStop() {
      const spot = (s, q, h) => raised(at(s, q), up(h)),
        [S, Q, eave, ridge] = [half + 0.28, front + 0.26, 2.3, 2.95],
        [seat, middle, notice] = [half * 0.52, half * 0.3, -half + 0.62];
      box(0, rear, half, 0.05, 0, 1.05, old.board, old.plank);
      pane(0, rear, fx, fz, half);
      if (level) {
        for (const s of [-half, half]) for (const q of [rear, front - 0.1]) box(s, q, 0.06, 0.06, 0, eave, old.iron);
        for (const s of [-half, half]) box(s, rear + 0.3, 0.04, 0.3, 0, 1.05, old.board, old.plank);
      }
      if (level > 1) {
        // Planks, bars of the panes, and a board under the eaves.
        for (let i = 1; i < 6; i++) box(-half + (2 * half * i) / 6, rear + 0.06, 0.015, 0.02, 0.05, 1.03, old.iron);
        for (const s of [-half / 3, half / 3]) box(s, rear, 0.03, 0.04, 1.05, eave, old.iron);
        for (const q of [front - 0.1, rear]) box(0, q, half, 0.04, eave - 0.2, eave, old.iron);
      }
      // The roof, its ends and its underside.
      facet([spot(-S, 0, ridge), spot(-S, Q, eave), spot(S, Q, eave), spot(S, 0, ridge)], old.roof);
      facet([spot(S, 0, ridge), spot(S, -Q, eave), spot(-S, -Q, eave), spot(-S, 0, ridge)], old.roof);
      facet([spot(S, -Q, eave), spot(S, 0, ridge), spot(S, Q, eave)], old.eave);
      facet([spot(-S, Q, eave), spot(-S, 0, ridge), spot(-S, -Q, eave)], old.eave);
      plate(...raised(at(0, 0), up(eave)), ex, ez, S, Q, old.plank, -1);

      box(middle, rear + 0.42, seat, 0.2, level > 1 ? 0.44 : 0, 0.52, ink.wood);
      if (level > 1) for (const s of [-0.7, 0.7]) box(middle + s * seat, rear + 0.42, 0.05, 0.16, 0, 0.44, old.iron);
      box(notice, rear + 0.06, 0.4, 0.03, 1.05, 2, old.board);
      face(notice, rear + 0.11, 0.36, 1.12, 1.95, ink.paper, DIM);
      if (level > 1) for (const y of [1.24, 1.42, 1.6]) face(notice, rear + 0.14, 0.26, y, y + 0.06, ink.row);

      // A post with a round sign at the front of the bus, over a board with the hours.
      const post = -half - 0.75,
        kerb = poleOf(stop.size);
      box(post, kerb, 0.04, 0.04, 0, 3.05, old.iron);
      for (const way of [1, -1]) {
        const disc = Array.from({ length: 10 }, (_, i) => (way * i * Math.PI) / 5).map((a) => spot(post + way * 0.045, kerb - 0.34 * Math.cos(a), 2.72 + 0.34 * Math.sin(a)));
        facet(disc, old.sign);
        for (const [q, wide, y0, y1] of [[-0.12, 0.035, 2.54, 2.9], [0.12, 0.035, 2.54, 2.9], [0, 0.12, 2.69, 2.75]])
          sheet(...at(post + way * 0.065, kerb + q), ex * way, ez * way, wide, up(y0), up(y1), old.mark, SOLID);
        sheet(...at(post + way * 0.06, kerb), ex * way, ez * way, 0.2, up(1.35), up(1.85), ink.paper, DIM);
      }
      return told(middle, seat, notice);
    }
  }

  /** A flat piece of three or four corners, counterclockwise as seen from outside. */
  function facet(corners, tone) {
    let nx = 0,
      ny = 0,
      nz = 0;
    corners.forEach(([ax, ay, az], i) => {
      const [bx, by, bz] = corners[(i + 1) % corners.length];
      nx += (ay - by) * (az + bz);
      ny += (az - bz) * (ax + bx);
      nz += (ax - bx) * (ay + by);
    });
    const l = Math.hypot(nx, ny, nz);
    const [first] = corners.map((p) => batch.push(...p, nx / l, ny / l, nz / l, tone, 0, 0, SOLID));
    for (let i = 2; i < corners.length; i++) batch.index.push(first, first + i - 1, first + i);
  }

  /**
   * Lead the pavement up to the slab of a stop: a ramp at both ends and a bevelled
   * kerb toward the road. Their outer edges lie just below the ground, so nothing
   * floats: a slope comes out of the raised pavement level with its top, and still
   * reaches the ground where the kerb is lowered. Each is left out where a road, a
   * building or another stop is near.
   */
  function apron({ stop, at, floor }, placed) {
    const { along, across } = stop.size;
    const free = (s, q) => {
      const [x, z] = at(s, q);
      return (
        !index.blocked(x, z) &&
        placed.every((o) => {
          const dx = (x - o.x) * METRES,
            dz = (z - o.z) * METRES;
          return (
            o === stop ||
            Math.abs(dx * o.ex + dz * o.ez) > o.size.along + RAMP[1] ||
            Math.abs(dx * o.fx + dz * o.fz) > o.size.across + LIP
          );
        })
      );
    };
    const level = (s, q) => ground(...at(s, q));
    const lip = [-1, -0.5, 0, 0.5, 1].every((s) => free(s * along, across + LIP)) ? LIP : 0;
    function ramp(side) {
      const rise = floor - Math.min(level(side * along, -across), level(side * along, across));
      const run = Math.max(RAMP[0], Math.min(RAMP[1], (2 * rise) / VERTICAL));
      return (
        [run, RAMP[0]].find((length) =>
          [0.5, 1].every((t) =>
            [-across, 0, across + lip].every((q) => free(side * (along + t * length), q)),
          ),
        ) ?? 0
      );
    }
    const runs = { 1: ramp(1), "-1": ramp(-1) };
    stop.ramps = runs;
    if (!lip && !runs[1] && !runs[-1]) return;

    // Straight edges bridge the hollows of the ground. Sink them by the deepest one.
    const edge = across + lip;
    let hollow = 0;
    function follow([s0, q0], [s1, q1]) {
      const from = level(s0, q0),
        to = level(s1, q1);
      for (let t = 0.125; t < 1; t += 0.125)
        hollow = Math.max(hollow, from + (to - from) * t - level(s0 + (s1 - s0) * t, q0 + (q1 - q0) * t));
    }
    follow([-along - runs[-1], edge], [along + runs[1], edge]);
    for (const side of [1, -1])
      follow([side * (along + runs[side]), -across], [side * (along + runs[side]), edge]);
    const top = (s, q) => raised(at(s, q), floor),
      // Never above the slab, where the street climbs past it.
      low = (s, q) => raised(at(s, q), Math.min(level(s, q) - hollow, floor) - 0.0006);

    if (lip)
      facet(
        [low(-along - runs[-1], edge), low(along + runs[1], edge), top(along, across), top(-along, across)],
        ink.granite,
      );
    for (const side of [1, -1]) {
      const s = side * along,
        end = side * (along + runs[side]);
      // Described for the right end; the left one is its mirror image.
      const piece = (corners, tone) => facet(side > 0 ? corners : corners.reverse(), tone);
      if (runs[side]) {
        piece([top(s, -across), top(s, across), low(end, edge), low(end, -across)], ink.paving);
        piece([low(s, -across), top(s, -across), low(end, -across)], ink.kerb);
        if (!lip) piece([low(s, across), low(end, across), top(s, across)], ink.kerb);
      } else if (lip) piece([low(s, across), top(s, across), low(s, edge)], ink.granite);
    }
  }

  const { sides: SIDES, most: MOST } = FIGURE[compact ? "compact" : "desktop"];
  const figureCost = { standing: 8 * SIDES, seated: 6 * SIDES + 40 };
  /** Someone at a stop, as simple as the people at the subway exits. */
  function figure({ stop, box, at, up }, pose, { s, q }, tone) {
    const { ex, ez, fx, fz } = stop;
    // A round part between two heights. Radii are along the kerb and across it.
    function tube([a0, b0], [a1, b1], y0, y1, low, high, cap) {
      const ring = (a, b, y, shade, flat) => {
        const first = vertices();
        for (let i = 0; i < SIDES; i++) {
          const angle = (2 * Math.PI * i) / SIDES,
            c = Math.cos(angle),
            d = Math.sin(angle),
            l = Math.hypot(c / a, d / b),
            u = c / a / l,
            v = d / b / l;
          const [px, pz] = at(s + c * a, q + d * b);
          if (flat) batch.push(px, up(y), pz, 0, 1, 0, shade, 0, 0, SOLID);
          else batch.push(px, up(y), pz, ex * u + fx * v, 0, ez * u + fz * v, shade, 0, 0, SOLID);
        }
        return first;
      };
      const foot = ring(a0, b0, y0, low),
        head = ring(a1, b1, y1, high);
      for (let i = 0; i < SIDES; i++) {
        const j = (i + 1) % SIDES;
        batch.index.push(foot + j, foot + i, head + i, foot + j, head + i, head + j);
      }
      if (!cap) return;
      const lid = ring(a1, b1, y1, high, true);
      for (let i = 2; i < SIDES; i++) batch.index.push(lid, lid + i, lid + i - 1);
    }
    const head = (y) => tube([0.1, 0.11], [0.1, 0.11], y, y + 0.28, ink.skin, ink.hair, true);
    if (pose === "standing") {
      tube([0.14, 0.11], [0.17, 0.13], 0, 0.8, ink.trousers, ink.trousers);
      tube([0.22, 0.16], [0.17, 0.12], 0.72, 1.4, tone, tone, true);
      head(1.4);
    } else {
      tube([0.2, 0.14], [0.17, 0.12], 0.52, 1.12, tone, tone, true);
      head(1.12);
      box(s, q + 0.24, 0.16, 0.24, 0.52, 0.68, ink.trousers);
      box(s, q + 0.42, 0.15, 0.08, 0, 0.52, ink.trousers);
    }
  }

  /**
   * Slopes and figures of all stops, within a budget of their own. The figures come
   * first, as there are few. Returns how many people wait.
   */
  function finish(sites) {
    const start = vertices(),
      most = STOP_FINISH_BUDGET[compact ? "compact" : "desktop"];
    const room = () => most - (vertices() - start);
    // Without a street there is no pavement to meet, and no bus to wait for.
    const order = sites
      .filter(({ stop }) => index.near(stop.x, stop.z, 45).some(({ seg }) => seg.kind !== "rail"))
      .map((site) => ({ site, rank: REGULARS.has(site.node[2]) ? -1 : noise(site.node[1], site.node[0]) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ site }) => site);
    let waiting = 0;
    for (const site of order) {
      const { node, stop, at, bench, reader } = site,
        look = noise(node[0], node[1]);
      waitingAt(node).forEach((pose, i) => {
        const spot =
          pose === "standing" ? reader : { s: bench.s + bench.half * ((look * 13) % 1 < 0.5 ? -0.4 : 0.5), q: bench.q };
        if (waiting >= MOST || figureCost[pose] > room()) return;
        if (index.blocked(...at(spot.s, spot.q), Boolean(stop.seg))) return;
        figure(site, pose, spot, coats[(Math.floor(look * 97) + 2 * i) % coats.length]);
        waiting++;
      });
    }
    // The parapet of a bridge leaves no room for ramps.
    for (const site of order) {
      if (room() < APRON_COST) break;
      if (!site.stop.seg) apron(site, sites.map(({ stop }) => stop));
    }
    return waiting;
  }

  /**
   * The scenery of the districts. It only takes vertices that the stops, crossings
   * and lights of the chunk left over from their budget, one step for every stop
   * before any stop gets its next. Returns the number of steps drawn.
   */
  function decorate(sites, room) {
    if (european) return 0; // screens and food carts, which such a town has not
    let props = 0;
    for (let k = 0; k < (compact ? 2 : 4); k++)
      for (const { theme, box, face, bays } of sites) {
        const next = scenery[theme][k],
          spot = next && bays[next.bay];
        if (!spot) continue;
        // Later steps build on earlier ones, so nothing may be skipped.
        if (next.size > room) return props;
        const tone = (name) => liveries[theme][name] ?? ink[name];
        for (const { s, q, long, wide, half, y0, y1, wall, roof, kind } of next.parts)
          if (half) face(spot.s + s, spot.q + q, half, y0, y1, tone(wall), kind);
          else box(spot.s + s, spot.q + q, long, wide, y0, y1, tone(wall), tone(roof), kind);
        room -= next.size;
        props++;
      }
    return props;
  }

  /* Crossings */
  const zebras = [],
    tactile = []; // the yellow strips, in units
  function crossing(node) {
    const frame = zebraAt(index, node, zebras);
    if (!frame) return;
    const { seg, ux, uz } = frame,
      { w } = seg,
      foot = frame;
    zebras.push(frame);
    // Carriageways of a divided road overlap in the painting. Meet halfway.
    const twin = index.twin(seg, foot.x, foot.z);
    const inner = twin ? Math.min(w / 2, twin.gap / 2) : w / 2;
    const left = twin?.travel === 1 ? -inner : -w / 2,
      right = twin?.travel === -1 ? inner : w / 2;
    const deep = crossingDepth(seg);
    const count = Math.max(3, Math.round((right - left) / (compact ? 2 : 1.2))),
      pitch = (right - left) / count;
    // Collected first: what the crossing does not need for its strips is left for cuts.
    const strips = [];
    for (let i = 0; i < count; i++)
      strips.push([-deep / 2, deep / 2, left + (i + 0.23) * pitch, left + (i + 0.77) * pitch, hongKong ? ink.crossing : ink.paint]);
    if (isStreet(seg)) finishCrossing(strips, { seg, foot, twin, left, right, deep });
    // Cuts that earlier crossings of the chunk did not need carry over to this one.
    spare += Math.max(0, CROSSING_COST[compact ? 1 : 0] - 4 * strips.length);
    for (const strip of worstFirst(frame, strips)) stripe(frame, ...strip);
  }
  /**
   * Strips in the order in which they should be cut, those that the terrain would come
   * through the most first. What then finds no vertices left has to be raised the least.
   */
  function worstFirst({ x, z, ux, uz, seg }, strips) {
    if (seg.deck) return strips;
    const outline = (s0, s1, t0, t1) =>
      [[s0, t1], [s1, t1], [s1, t0], [s0, t0]].map(([s, t]) => [
        x + (ux * s - uz * t) / METRES, z + (uz * s + ux * t) / METRES,
      ]);
    const limit = (pick, k) => pick(...strips.map((strip) => strip[k]));
    // Most crossings lie within one triangle of the terrain: nothing to cut.
    const all = outline(limit(Math.min, 0), limit(Math.max, 1), limit(Math.min, 2), limit(Math.max, 3));
    if (flatPieces(all, ground).length < 2) return strips;
    return strips
      .map((strip) => {
        const [s0, s1, t0, t1] = strip,
          corners = outline(s0, s1, t0, t1).map(([px, pz]) => [px, ground(px, pz), pz]);
        return { strip, depth: burial(corners, ground) };
      })
      .sort((a, b) => b.depth - a.depth)
      .map(({ strip }) => strip);
  }
  /** Tactile paving and stop lines of a crossing, as further \`strips\` for stripe(). */
  function finishCrossing(strips, { seg, foot, twin, left, right, deep }) {
    const { ux, uz, w } = seg;
    // Yellow tactile paving where the pavement meets the crossing, on both sides of
    // the street but neither on a median nor on another carriageway.
    if (!seg.deck && seg.kind !== "motorway")
      for (const side of [-1, 1]) {
        if (seg.flow?.bus || (twin && !twin.alone && side === -twin.travel)) continue;
        const t = side * (w / 2 + 0.8);
        const [px, pz] = [foot.x - (uz * t) / METRES, foot.z + (ux * t) / METRES];
        if (index.blocked(px, pz)) continue;
        strips.push([-deep / 2, deep / 2, t - 0.35, t + 0.35, ink.tactile, true]);
        tactile.push({ x: px, z: pz, ux, uz, along: deep / 2 / METRES, across: 0.35 / METRES });
      }
    for (const way of [1, -1]) {
      if (twin && way !== twin.travel) continue;
      const s = -way * (deep / 2 + 2.4);
      // Traffic that has just left a junction does not stop again.
      const leaving = [0, 5, 10].some((d) =>
        index.crossed(seg, foot.x + (ux * (s - way * d)) / METRES, foot.z + (uz * (s - way * d)) / METRES),
      );
      if (leaving) continue;
      const from = twin || way < 0 ? left + 0.3 : 0.25,
        to = twin || way > 0 ? right - 0.3 : -0.25;
      strips.push([s - 0.3, s + 0.3, from, to]);
    }
  }

  /* Traffic lights */
  const lights = [];
  function light(spot) {
    const { x, z, ax, az, rx, rz, w, seg, oneWay, lane } = spot;
    if (sameLight(lights, spot)) return;
    lights.push(spot);
    const foot = seg.deck ? index.surface(seg, x, z) : standing(x, z);
    // The arm stays clear of a road that is higher than its verge.
    const base = Math.max(foot, index.surface(seg, ...lane));
    const up = (metres) => base + metres * VERTICAL;
    const reach = 1.2 + Math.min(6, (oneWay ? w : w / 2) * 0.7);
    const beside = (t, out = 0) => [
      x + (-rx * t + ax * out) / METRES,
      z + (-rz * t + az * out) / METRES,
    ];
    block(x, z, rx, rz, 0.16, 0.16, foot - 0.015, up(6.7), ink.metal);
    block(...beside(reach / 2), rx, rz, reach / 2, 0.1, up(6.15), up(6.4), ink.metal);
    block(...beside(reach, 0.12), rx, rz, 1.3, 0.22, up(5.85), up(6.7), ink.dark);
    // Both directions of one street agree. From the driver's left: red, amber, green.
    // moving-town.js lights the lamps of a town with traffic, so that here all of them are off.
    const go = greenLight(spot),
      off = Boolean(map.moving);
    for (const [t, tone, on] of [
      [0.82, go || off ? ink.redOff : ink.red, !go && !off],
      [0, ink.amberOff, false],
      [-0.82, go && !off ? ink.green : ink.greenOff, go && !off],
    ])
      sheet(...beside(reach + t, 0.42), ax, az, 0.31, up(6.08), up(6.47), tone, on ? LIT : SOLID);
    // A stop line, unless a crossing nearby brings its own.
    if (zebrasNear.some((c) => Math.hypot(c[0] - lane[0], c[1] - lane[1]) * METRES < 20)) return;
    const frame = { x: lane[0], z: lane[1], ux: -ax, uz: -az, seg };
    spare = 0; // LIGHT_COST leaves nothing for cuts
    stripe(frame, -0.3, 0.3, oneWay ? 0.3 - w / 2 : 0.25, w / 2 - 0.3);
  }

  const vertices = () => batch.position.length / 3,
    start = vertices();
  const placed = [],
    sites = [];
  for (const node of stops) {
    const stop = placeStop(index, node[0], node[1], placed);
    placed.push(stop);
    sites.push(shelter(stop, node));
  }
  crossings.forEach(crossing);
  for (const [x, z] of signals) placeSignals(index, x, z).forEach(light);
  const allowed =
    placed.length * COST[level] +
    zebras.length * CROSSING_COST[compact ? 1 : 0] +
    lights.length * LIGHT_COST;
  const furniture = vertices() - start;
  // Vehicles have a budget of their own, so neither paint nor scenery gives way to them.
  const markings = yield* roadPaintSteps(batch, chunk, index, data.crossings, [CHUNK_W, CHUNK_D], compact);
  yield;
  const vehicles = placeTraffic(
    index, chunk, [CHUNK_W, CHUNK_D], { stops: placed, lights, crossings: zebrasNear, moving: map.moving }, compact,
  );
  const solid = vehicles.filter(({ type }) => type !== "car"),
    cars = vehicles.filter(({ type }) => type === "car").map((o) => carOf(index.surface, o));
  for (const vehicle of solid) drawVehicle(batch, index.surface, vehicle);
  const costOf = (what) => solid.reduce((sum, { type }) => sum + VEHICLES[type][what], 0),
    traffic = {
      count: vehicles.length,
      queued: vehicles.filter(({ queued }) => queued).length,
      triangles: costOf("triangles"),
      vertices: costOf("vertices"),
    },
    paint = markings;
  const props = decorate(sites, allowed - furniture);
  const beforeFinish = vertices(),
    waiting = finish(sites),
    finishVertices = vertices() - beforeFinish;
  // Last, so that lamps take nothing from the stops and step aside for all the rest.
  const beforeLamps = vertices(),
    lamps = placeLamps(index, chunk, [CHUNK_W, CHUNK_D], { stops: placed, lights, nodes: data, drives: map.drives }, compact);
  for (const lamp of lamps) drawLamp({ block, sheet, plate }, standing, lamp, compact);
  const lampVertices = vertices() - beforeLamps;
  // Asked for every plant and every person, so only what is close by is looked at.
  const around = nearby(COVER_CELL);
  for (const lamp of lamps) around.add("lamps", lamp.x, lamp.z, lamp);
  for (const strip of tactile) around.add("tactile", strip.x, strip.z, strip);
  for (const stop of placed) around.add("placed", stop.x, stop.z, stop);
  const covered = (x, z, margin = 0) => {
    const { lamps, tactile, placed } = around.at(x, z);
    return (
      lamps.some((lamp) => lampCovers(lamp, x, z, margin)) ||
      tactile.some((o) => {
        const dx = x - o.x,
          dz = z - o.z,
          // Crowns of trees may reach over a yellow strip, but nothing stands on it.
          room = Math.min(margin, TACTILE_ROOM);
        return (
          Math.abs(dx * o.ux + dz * o.uz) < o.along + room &&
          Math.abs(dz * o.ux - dx * o.uz) < o.across + room
        );
      }) ||
      placed.some(({ x: px, z: pz, fx, fz, ex, ez, size, ramps }) => {
        const dx = x - px,
          dz = z - pz,
          s = dx * ex + dz * ez,
          ramp = ramps?.[s > 0 ? 1 : -1] ?? 0;
        return (
          Math.abs(s) < (size.along + ramp) / METRES + margin &&
          Math.abs(dx * fx + dz * fz) < size.across / METRES + margin
        );
      })
    );
  };
  const round = (x, z, y, radius) => ({ x, z, y, ex: 1, ez: 0, along: 0, across: 0, radius });
  const posts = [
    ...lamps.map(({ x, z }) => round(x, z, ground(x, z), compact ? 0.09 : 0.2)),
    ...lights.map(({ x, z, seg }) => round(x, z, index.surface(seg, x, z), 0.16)),
    ...placed.flatMap(({ x, z, fx, fz, ex, ez, size, seg }) => {
      const y = index.surface(seg, x, z);
      // The route pole, as in shelter().
      const s = -size.length / 2 - 0.75,
        q = poleOf(size);
      return [
        { x, z, y, ex, ez, along: size.length / 2, across: size.depth / 2, radius: 0 },
        round(x + (ex * s + fx * q) / METRES, z + (ez * s + fz * q) / METRES, y, 0.06),
      ];
    }),
  ];
  return {
    posts,
    stops: placed.length,
    crossings: zebras.length,
    lights: lights.length,
    lamps: lamps.length,
    lanterns: lamps,
    traffic, props, paint, lampVertices, finishVertices, waiting, level, covered,
    /** For street-people.js and car-fleet.js: the roads, the level of the pavement, crossings, stops and cars. */
    scene: { index, standing, zebras, sites: placed, cars },
  };
}
const raised = ([x, z], y) => [x, y, z];
