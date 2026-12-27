import * as T from "three";
import { CHUNK as SIZE } from "./chunk-size.js";
import { isMajor } from "./road-flow.js";
import { deckLevels, METRES, VERTICAL } from "./walk-path.js";

// Roadsides of the motorways, first of all around interchanges: crash barriers, chevron boards
// on bends, sign gantries and the barrier between both directions. Everything joins the close-up mesh of a
// chunk, so it costs no draw call and nothing per frame, and only on the ground: decks
// belong to flyovers.js. Lengths are metres unless they say otherwise.

/** Most vertices added to one chunk. */
export const INTERCHANGE_BUDGET = { desktop: 12000, compact: 3000 };
/** How far from the middle of an interchange, or a place on a motorway, details reach, in units. */
export const INTERCHANGE_REACH = 2.8;
const SPREAD = 2.6; // units from one such place to the next, so that none of a motorway is left out

const CELL = 0.25, // units
  WIDEST = 30; // metres around a segment within which the index finds it
const SOLID = -1, // codes of the `facade` attribute, see region.js
  REFLECTOR = -4; // glows faintly after dark
// From the edge of the carriageway.
const RAIL = 1.4,
  BOARD = 2,
  POST = 2.1;
const MEDIAN = { least: 1.4, most: 7, twin: 6 }; // room for a barrier, and how close there is only one
const STEP = 3; // between the places that are tested along a road
// `gantries` and `boards` are the most around one spot.
const LOOK = {
  desktop: { post: 12, posts: 4, station: 15, gantries: 1, boards: 4 },
  compact: { post: 36, posts: 2, station: 36, gantries: 1, boards: 2 },
};
const SIGNS = 5; // units between two gantries over one direction

const color = (hex) => new T.Color(hex);
const SILVER = color("#d3dad9"),
  SILVER_DARK = color("#a4aeae"),
  STEEL = color("#8d9896"),
  GREEN = color("#14704a"),
  WHITE = color("#f4f5ee"),
  YELLOW = color("#edbd2f"),
  BLACK = color("#25292a"),
  CONCRETE = color("#c6c6bf"),
  CONCRETE_TOP = color("#d8d7cf");

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const mainline = (road) => road.kind === "motorway" && isMajor(road);

/** The places around which roadsides are finished: all along the motorways. */
export function motorwaySpots(map) {
  const spots = [];
  for (const { p } of map.roads.filter(mainline))
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4));
      for (let k = 0; k <= steps; k++) {
        const [x, z] = [0, 1].map((n) => mix(a[n], b[n], k / steps));
        if (spots.every((o) => Math.hypot(o.x - x, o.z - z) > SPREAD)) spots.push({ x, z });
      }
    }
  return spots;
}
/** Units from a point to the closest of `spots`, or Infinity where that is far beyond their reach. */
function distanceTo(spots) {
  const cells = new Map(),
    far = Math.ceil(INTERCHANGE_REACH + 1);
  for (const spot of spots) {
    const [i, j] = [Math.floor(spot.x), Math.floor(spot.z)];
    for (let a = i - far; a <= i + far; a++)
      for (let b = j - far; b <= j + far; b++) {
        const key = a * 4096 + b;
        if (cells.has(key)) cells.get(key).push(spot);
        else cells.set(key, [spot]);
      }
  }
  return (x, z) => {
    let least = Infinity;
    for (const o of cells.get(Math.floor(x) * 4096 + Math.floor(z)) ?? []) least = Math.min(least, Math.hypot(x - o.x, z - o.z));
    return least;
  };
}

/** Metres from a point to a segment. */
function toSegment(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - ax - t * dx, z - az - t * dz) * METRES;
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

/* ---------- What is in the way ---------- */

/** Tells which places around the `spots` are free. */
function createObstacles(map, ground, spots, away) {
  const cells = new Map(),
    key = (i, j) => i * 4096 + j,
    reach = INTERCHANGE_REACH + 0.5;
  const close = ({ box: b }) =>
    spots.some(
      ({ x, z }) => b[0] < x + reach && b[1] > x - reach && b[2] < z + reach && b[3] > z - reach,
    );
  function put(item, [ax, az], [bx, bz]) {
    const m = WIDEST / METRES;
    const span = (n) => Math.floor(n / CELL);
    for (let i = span(Math.min(ax, bx) - m); i <= span(Math.max(ax, bx) + m); i++)
      for (let j = span(Math.min(az, bz) - m); j <= span(Math.max(az, bz) + m); j++) {
        // Long roads leave the area, which needs no index out there.
        if (away((i + 0.5) * CELL, (j + 0.5) * CELL) > reach) continue;
        const k = key(i, j);
        if (cells.has(k)) cells.get(k).push(item);
        else cells.set(k, [item]);
      }
  }
  const line = (p, item) => {
    for (let i = 1; i < p.length; i++) put({ ...item, a: p[i - 1], b: p[i] }, p[i - 1], p[i]);
  };
  const roads = map.roads.filter(close);
  for (const road of roads)
    line(road.p, { road, half: road.w / 2, deck: Boolean(deckLevels(road, ground)) });
  for (const s of (map.streams ?? []).filter(close)) line(s.p, { half: s.w / 2 + 1 });
  const solids = [
    ...(map.buildings ?? []).filter(close).map(({ p, box }) => ({ rings: [p], box })),
    ...(map.areas ?? []).filter((a) => a.kind === "water" && close(a)),
  ];
  const within = new Map(); // cell -> the solids whose box touches it
  for (const solid of solids) {
    for (const ring of solid.rings) line([...ring, ring[0]], { half: 0.6 });
    const [i0, i1, j0, j1] = solid.box.map((n) => Math.floor(n / CELL));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = key(i, j);
        if (within.has(k)) within.get(k).push(solid);
        else within.set(k, [solid]);
      }
  }

  const cell = (x, z) => key(Math.floor(x / CELL), Math.floor(z / CELL)),
    at = (x, z) => cells.get(cell(x, z)) ?? [];
  return {
    roads,
    /**
     * Whether a place is `margin` metres from everything, and `own` metres from the
     * edge of `road` itself. Decks keep more room, as they have abutments and girders.
     */
    free(x, z, margin, road, own = margin) {
      for (const o of at(x, z)) {
        const least = o.road === road && road ? own : margin + (o.deck ? 1.5 : 0);
        if (toSegment(x, z, o.a, o.b) < o.half + least) return false;
      }
      return !(within.get(cell(x, z)) ?? []).some(
        ({ rings, box: b }) =>
          x > b[0] && x < b[1] && z > b[2] && z < b[3] &&
          inside(rings[0], x, z) && !rings.slice(1).some((r) => inside(r, x, z)),
      );
    },
    /** Whether a deck passes within `metres` of a place. */
    belowDeck: (x, z, metres) =>
      at(x, z).some((o) => o.deck && toSegment(x, z, o.a, o.b) < o.half + metres),
  };
}

/* ---------- Plan ---------- */

/** A road with its directions, and how its parallels turn at every point. */
function traced(road) {
  const p = road.p.filter((q, i) => !i || Math.hypot(q[0] - road.p[i - 1][0], q[1] - road.p[i - 1][1]) > 1e-6);
  const from = [0],
    ways = [];
  for (let i = 1; i < p.length; i++) {
    const dx = p[i][0] - p[i - 1][0],
      dz = p[i][1] - p[i - 1][1],
      l = Math.hypot(dx, dz);
    ways.push([dx / l, dz / l]);
    from.push(from[i - 1] + l * METRES);
  }
  // To the right of the road, long enough to keep parallels at their distance.
  const miters = p.map((_, i) => {
    const a = ways[Math.max(0, i - 1)],
      b = ways[Math.min(ways.length - 1, i)],
      k = 1 / Math.max(0.6, 1 + dot(a, b));
    return [-(a[1] + b[1]) * k, (a[0] + b[0]) * k];
  });
  const length = from.at(-1);
  /** The place `s` metres along and `t` to the right, with the direction there. */
  function at(s, t = 0) {
    let i = 1;
    while (i < p.length - 1 && s > from[i]) i++;
    const k = clamp((s - from[i - 1]) / (from[i] - from[i - 1]), 0, 1);
    const n = [0, 1].map((c) => mix(miters[i - 1][c], miters[i][c], k));
    const [x, z] = [0, 1].map((c) => mix(p[i - 1][c], p[i][c], k) + (n[c] * t) / METRES);
    return { x, z, n, way: ways[i - 1] };
  }
  return { road, p, from, ways, length, at };
}

/** Stretches of a line where every tested place is free, as [from, to]. */
function stretches({ length, at }, away, least, test) {
  const found = [],
    count = Math.max(1, Math.ceil(length / STEP));
  let start = null,
    last = null;
  const end = () => {
    if (start !== null && last - start >= least) found.push([start, last]);
    start = null;
  };
  for (let i = 0; i <= count; i++) {
    const s = (length * i) / count;
    const { x, z } = at(s);
    if (away(x, z) < INTERCHANGE_REACH && test(s)) {
      start ??= s;
      last = s;
    } else end();
  }
  end();
  return found;
}

/** Cut a stretch into linked pieces, which the budget keeps or drops one by one. */
function cut([from, to], size, make) {
  const count = Math.max(1, Math.round((to - from) / size)),
    pieces = [];
  for (let i = 0; i < count; i++) {
    const piece = make(mix(from, to, i / count), mix(from, to, (i + 1) / count));
    piece.before = pieces.at(-1) ?? null;
    if (piece.before) piece.before.after = piece;
    pieces.push(piece);
  }
  return pieces;
}

/**
 * Everything that may stand beside the motorways, the closest to an interchange first. `rails` are
 * pieces along one side of a road or, as `median`, between both directions. `gantries` and
 * `boards` are single places.
 */
export function planInterchangeDetail(map, ground, compact = false, spots = motorwaySpots(map)) {
  const look = compact ? LOOK.compact : LOOK.desktop,
    away = distanceTo(spots);
  const obstacles = createObstacles(map, ground, spots, away),
    { free, belowDeck } = obstacles;
  const lines = obstacles.roads
    .filter((r) => r.kind === "motorway" && r.p.length > 1)
    .map((r) => ({ ...traced(r), deck: Boolean(deckLevels(r, ground)) }))
    .filter(({ length }) => length > 1)
    .sort((a, b) => b.road.w - a.road.w);

  // Segments of motorways by cell, each in all cells within 60 m of it.
  const FAR = 60 / METRES,
    beside = new Map(),
    part = (n) => Math.floor(n / FAR);
  for (const { road, p, ways } of lines)
    ways.forEach((way, i) => {
      const [a, b] = [p[i], p[i + 1]];
      for (let u = part(Math.min(a[0], b[0])) - 1; u <= part(Math.max(a[0], b[0])) + 1; u++)
        for (let v = part(Math.min(a[1], b[1])) - 1; v <= part(Math.max(a[1], b[1])) + 1; v++) {
          const k = u * 4096 + v;
          if (!beside.has(k)) beside.set(k, []);
          beside.get(k).push({ road, way, a, b });
        }
    });
  /** Metres to the right of a place where the other direction of the motorway runs. */
  function opposite(road, { x, z, way }) {
    let best = null;
    for (const { road: o, way: w, a, b } of beside.get(part(x) * 4096 + part(z)) ?? []) {
      const straight = w[0] * way[0] + w[1] * way[1];
      if (o === road || Math.abs(straight) < 0.9 || mainline(o) !== mainline(road)) continue;
      const side = Math.abs((a[1] - z) * w[0] - (a[0] - x) * w[1]) * METRES;
      if (side <= 9 || (best !== null && side >= Math.abs(best)) || toSegment(x, z, a, b) > 60) continue;
      best = Math.sign(((a[1] - z) * w[0] - (a[0] - x) * w[1]) * straight) * side;
    }
    return best;
  }

  const rails = [],
    boards = [],
    signs = [],
    medians = new Map(), // cell -> places of barriers between both directions, which need only one
    plot = (n) => Math.floor((n * METRES) / MEDIAN.twin);
  const twinned = ({ x, z }) => {
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        for (const o of medians.get((plot(x) + i) * 65536 + plot(z) + j) ?? [])
          if (Math.hypot(o.x - x, o.z - z) * METRES < MEDIAN.twin) return true;
    return false;
  };
  for (const line of lines) {
    if (line.deck) continue;
    const { road, length, at } = line,
      half = road.w / 2,
      main = mainline(road);
    const rank = (s) => {
      const { x, z } = at(s);
      return away(x, z);
    };
    /** Metres to the right where the middle between both directions runs, if that is narrow. */
    const known = new Map();
    const middle = (s) => {
      if (known.has(s)) return known.get(s);
      const other = opposite(road, at(s)),
        gap = Math.abs(other) - road.w, // both directions are about as wide
        t = other !== null && gap >= MEDIAN.least && gap <= MEDIAN.most ? other / 2 : null;
      known.set(s, t);
      return t;
    };
    const narrow = new Set(); // sides on which the barrier takes the place of a rail
    if (main) {
      const own = [];
      const clear = (s) => {
        const t = middle(s);
        if (t === null) return false;
        narrow.add(Math.sign(t));
        const q = at(s, t);
        if (twinned(q) || !free(q.x, q.z, MEDIAN.least / 2 - 0.05, road)) return false;
        own.push(q);
        return true;
      };
      for (const stretch of stretches(line, away, 15, clear))
        rails.push(
          ...cut(stretch, look.post * look.posts, (from, to) => ({
            line, side: 1, from, to, median: middle, rank: rank((from + to) / 2),
          })),
        );
      for (const q of own) {
        const k = plot(q.x) * 65536 + plot(q.z);
        if (medians.has(k)) medians.get(k).push(q);
        else medians.set(k, [q]);
      }
    }
    for (const side of [-1, 1]) {
      const open = (s) => {
        if (narrow.has(side) && Math.sign(middle(s) ?? 0) === side) return false;
        const q = at(s, side * (half + RAIL));
        return free(q.x, q.z, 0.9, road, RAIL - 0.4);
      };
      for (const stretch of stretches(line, away, 15, open))
        rails.push(
          ...cut(stretch, look.post * look.posts, (from, to) => ({
            line, side, from, to, rank: rank((from + to) / 2),
          })),
        );
    }

    if (!main) {
      // Boards stand outside a bend, across the view of those who drive into it.
      for (let s = 12; s < length - 12; s += 6) {
        const a = at(s - 12).way,
          b = at(s + 12).way,
          turn = Math.asin(clamp(a[0] * b[1] - a[1] * b[0], -1, 1));
        if (Math.abs(turn) < 0.2) continue; // a radius of about 120 m
        const side = -Math.sign(turn),
          q = at(s, side * (half + BOARD));
        if (away(q.x, q.z) > INTERCHANGE_REACH || !free(q.x, q.z, 1.2, road, BOARD - 0.4)) continue;
        boards.push({ x: q.x, z: q.z, way: q.way, turn: -side, road, rank: rank(s) });
      }
    }
    for (let s = 20; s < length - 20; s += 8) {
      const mid = at(s),
        d = away(mid.x, mid.z);
      if (d > INTERCHANGE_REACH - 0.2 || dot(at(s - 20).way, at(s + 20).way) < 0.996) continue;
      // Traffic keeps right, so the other direction runs on the left.
      const facing = opposite(road, mid);
      // Two lanes only count as a motorway of their own beside their other direction.
      if (!main && !(facing < 0)) continue;
      const travel = facing > 0 ? -1 : 1,
        way = mid.way.map((n) => n * travel),
        right = [-way[1], way[0]],
        spot = (t) => [mid.x + (right[0] * t) / METRES, mid.z + (right[1] * t) / METRES];
      const reach = half + POST;
      if (![-reach, 0, reach].every((t) => !belowDeck(...spot(t), 12))) continue;
      if (!free(...spot(reach), 1.2, road, POST - 0.4)) continue;
      // Without room between both directions the beam hangs from one post.
      const portal = free(...spot(-reach), 1, road, POST - 0.4);
      signs.push({
        x: mid.x, z: mid.z, way, right, reach, portal, road, main,
        rank: Math.abs(d - 1.3) + (main ? 0 : 5),
      });
    }
  }
  /** Whether a slip road really leaves ahead of a gantry, which then has an arrow to the side. */
  const exit = ({ x, z, way, right, main }) => main && lines.some(({ road: o, ways }) => {
    if (mainline(o)) return false;
    return [[o.p[0], ways[0]], [o.p.at(-1), ways.at(-1).map((n) => -n)]].some(([p, out]) => {
      const v = [p[0] - x, p[1] - z],
        ahead = dot(v, way),
        aside = dot(v, right);
      return ahead > 0.15 && ahead < 2.5 && dot(out, way) > 0.8 &&
        aside > -0.06 && aside < 0.1 + ahead * 0.15;
    });
  });
  const near = (a, b) => a.rank - b.rank;
  /** The best places that keep their distance, equally many for each spot. */
  function choose(list, most, apart) {
    const taken = [];
    spots.forEach((spot) => {
      const here = list.filter((q) => Math.hypot(q.x - spot.x, q.z - spot.z) <= INTERCHANGE_REACH);
      let left = most;
      for (const q of here) {
        if (!left) break;
        if (q.main === false) continue; // a narrow gantry
        if (taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < apart(o, q))) continue;
        taken.push(q);
        left--;
      }
    });
    return taken;
  }
  return {
    rails: rails.sort(near),
    boards: choose(boards.sort(near), look.boards, () => 20 / METRES),
    // Portals over the same direction stand further apart than over opposite ones.
    gantries: choose(
      signs.sort(near), look.gantries,
      (a, b) => (dot(a.way, b.way) > 0 ? SIGNS : 0.35),
    ).map((sign) => ({ ...sign, exit: exit(sign) })),
  };
}

/* ---------- Shapes ---------- */

/** Collects shapes, so that one that no longer fits can be left out as a whole. */
function createPen() {
  const vertices = [],
    index = [];
  const vertex = (p, n, c, code = SOLID) => {
    const l = Math.hypot(...n) || 1;
    return vertices.push([...p, ...n.map((m) => m / l), c, 0, 0, code]) - 1;
  };
  /** A triangle that faces the way its normals point. */
  function face(a, b, c) {
    const [p, q, r] = [a, b, c].map((i) => vertices[i]);
    const u = [0, 1, 2].map((k) => q[k] - p[k]),
      v = [0, 1, 2].map((k) => r[k] - p[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = n.reduce((sum, m, k) => sum + m * (p[3 + k] + q[3 + k] + r[3 + k]), 0);
    if (out < 0) index.push(a, c, b);
    else index.push(a, b, c);
  }
  function quad(corners, n, c, code) {
    const [i, j, k, l] = corners.map((p) => vertex(p, n, c, code));
    face(i, j, k);
    face(i, k, l);
  }
  /** Join two rows of vertices. */
  function join(a, b) {
    for (let i = 1; i < a.length; i++) {
      face(a[i - 1], a[i], b[i]);
      face(a[i - 1], b[i], b[i - 1]);
    }
  }
  /**
   * An upright box around [x, z], `u` along `way` and `v` across it to each side, in
   * metres, between two heights in units. `sides` picks from: ahead, back, right, left.
   */
  function box(x, z, way, u, v, low, high, c, { sides = [0, 1, 2, 3], top = false, bottom = false } = {}) {
    const right = [-way[1], way[0]];
    const at = (s, t, y) => [
      x + (way[0] * s + right[0] * t) / METRES,
      y,
      z + (way[1] * s + right[1] * t) / METRES,
    ];
    const outlines = [
      [[u, -v], [u, v], way],
      [[-u, -v], [-u, v], way.map((n) => -n)],
      [[-u, v], [u, v], right],
      [[-u, -v], [u, -v], right.map((n) => -n)],
    ];
    for (const k of sides) {
      const [a, b, n] = outlines[k];
      quad([at(...a, low), at(...b, low), at(...b, high), at(...a, high)], [n[0], 0, n[1]], c);
    }
    for (const [wanted, y, n] of [[top, high, 1], [bottom, low, -1]])
      if (wanted) quad([at(-u, -v, y), at(u, -v, y), at(u, v, y), at(-u, v, y)], [0, n, 0], c);
  }
  return { vertices, index, vertex, face, quad, join, box };
}

/** Metres along a piece at which its shape needs a row: bends, and in between. */
function rowsOf({ line, from, to }, step) {
  const stops = [from, ...line.from.filter((s) => s > from + 0.5 && s < to - 0.5), to];
  return stops.flatMap((s, i) => {
    if (!i) return [s];
    const count = Math.ceil((s - stops[i - 1]) / step - 1e-6);
    return Array.from({ length: count }, (_, k) => mix(stops[i - 1], s, (k + 1) / count));
  });
}

function drawRail(pen, piece, ground, look, compact) {
  const { line, side, from, to } = piece,
    half = line.road.w / 2;
  const outer = compact ? [[0.92, 0.25], [0.5, -0.1]] : [[0.92, 0.7], [0.71, -0.5], [0.5, 0.35]];
  const front = outer.map(() => []),
    back = [[], []],
    top = [[], []];
  for (const s of rowsOf(piece, look.station)) {
    const a = line.at(s, side * (half + RAIL)),
      b = line.at(s, side * (half + RAIL + 0.16)),
      y = ground(a.x, a.z),
      n = a.n.map((m) => m * side); // away from the road
    outer.forEach(([h, tilt], k) =>
      front[k].push(pen.vertex([a.x, y + h * VERTICAL, a.z], [-n[0], tilt, -n[1]], k === 1 && !compact ? SILVER_DARK : SILVER)),
    );
    [0.92, 0.5].forEach((h, k) =>
      back[k].push(pen.vertex([b.x, y + h * VERTICAL, b.z], [n[0], 0, n[1]], SILVER_DARK)),
    );
    if (!compact)
      [a, b].forEach((q, k) => top[k].push(pen.vertex([q.x, y + 0.92 * VERTICAL, q.z], [0, 1, 0], SILVER)));
  }
  for (let k = 1; k < front.length; k++) pen.join(front[k - 1], front[k]);
  pen.join(...back);
  if (!compact) pen.join(...top);
  const count = Math.max(1, Math.round((to - from) / look.post));
  // The piece that follows brings the post at the seam.
  for (let i = 0; i < count + (piece.after ? 0 : 1); i++) {
    const { x, z, way } = line.at(mix(from, to, i / count), side * (half + RAIL + 0.28)),
      y = ground(x, z);
    pen.box(x, z, way, 0.1, 0.1, y - 0.002, y + 0.86 * VERTICAL, STEEL, {
      sides: compact ? [0, side > 0 ? 2 : 3] : [0, 1, side > 0 ? 2 : 3],
    });
  }
}

/** A concrete barrier between both directions: two sloping faces and a flat top. */
function drawMedian(pen, piece, ground, look) {
  const { line, median } = piece,
    strips = [0, 1, 2, 3, 4, 5].map(() => []);
  let last = null; // where the other direction cannot be told, the barrier goes on in line
  for (const s of rowsOf(piece, look.station)) {
    const t = (last = median(s) ?? last ?? median((piece.from + piece.to) / 2) ?? 0),
      { x, z, n } = line.at(s, t),
      y = ground(x, z);
    [[-0.32, 0, -1, 0.2], [-0.12, 1.1, -1, 0.2], [-0.12, 1.1, 0, 1], [0.12, 1.1, 0, 1], [0.12, 1.1, 1, 0.2], [0.32, 0, 1, 0.2]]
      .forEach(([u, h, out, up], k) =>
        strips[k].push(pen.vertex(
          [x + (n[0] * u) / METRES, y + (h ? h * VERTICAL : -0.002), z + (n[1] * u) / METRES],
          [n[0] * out, up, n[1] * out], k === 2 || k === 3 ? CONCRETE_TOP : CONCRETE,
        )),
      );
  }
  for (const k of [0, 2, 4]) pen.join(strips[k], strips[k + 1]);
}

/** A flat shape on a board: metres to the right and up, seen by those who drive up. */
function boardOf({ x, z, way }, base) {
  const right = [-way[1], way[0]];
  return (u, h, off) => [
    x + (right[0] * u - way[0] * off) / METRES,
    base + h * VERTICAL,
    z + (right[1] * u - way[1] * off) / METRES,
  ];
}

function drawChevron(pen, board, ground) {
  const y = ground(board.x, board.z),
    at = boardOf(board, y),
    toward = [-board.way[0], 0, -board.way[1]],
    { turn } = board;
  pen.box(board.x, board.z, board.way, 0.07, 0.07, y - 0.002, y + 1.1 * VERTICAL, STEEL, { sides: [0, 1] });
  const plate = (off) => [[-0.6, 1], [0.6, 1], [0.6, 2.3], [-0.6, 2.3]].map(([u, h]) => at(u, h, off));
  pen.quad(plate(0.1), toward, YELLOW, REFLECTOR);
  pen.quad(plate(0.02), toward.map((n) => -n), STEEL);
  for (const h of [1.12, 2.18])
    pen.quad(
      [[-0.4, h], [0, h], [0.42, 1.65], [0.02, 1.65]].map(([u, v]) => at(u * turn, v, 0.16)),
      toward,
      BLACK,
    );
}

function drawGantry(pen, sign, ground) {
  const { x, z, way, right, reach, portal, exit, main } = sign;
  const spot = (t) => [x + (right[0] * t) / METRES, z + (right[1] * t) / METRES];
  const posts = portal ? [-reach, reach] : [reach],
    base = Math.max(...[-reach, 0, reach].map((t) => ground(...spot(t))));
  const low = base + 6.6 * VERTICAL,
    high = base + 7.3 * VERTICAL;
  for (const t of posts) {
    const [px, pz] = spot(t);
    pen.box(px, pz, way, 0.24, 0.24, ground(px, pz) - 0.003, high, STEEL);
  }
  const left = portal ? -reach : -reach * 0.5,
    middle = spot((left + reach) / 2);
  pen.box(...middle, way, 0.2, (reach - left) / 2, low, high, SILVER_DARK, { sides: [0, 1, 2, 3], top: true, bottom: true });

  const at = boardOf(sign, base),
    toward = [-way[0], 0, -way[1]];
  const rect = (u, w, h0, h1, off) =>
    [[u - w, h0], [u + w, h0], [u + w, h1], [u - w, h1]].map(([a, b]) => at(a, b, off));
  // One panel above the through lanes, the other above the lane on the right.
  for (const [u, slant] of main ? [[-1.6, 0], [4.9, exit ? 0.75 : 0]] : [[0, 0]]) {
    pen.quad(rect(u, 2.7, 5.5, 8.5, 0.35), toward, WHITE, REFLECTOR);
    pen.quad(rect(u, 2.55, 5.6, 8.4, 0.42), toward, GREEN, REFLECTOR);
    pen.quad(rect(u, 2.7, 5.5, 8.5, 0.27), toward.map((n) => -n), STEEL);
    const c = Math.cos(slant),
      s = Math.sin(slant),
      turned = ([a, b]) => at(u + a * c + b * s, 7 - a * s + b * c, 0.5);
    pen.quad([[-0.2, -1], [0.2, -1], [0.2, 0.25], [-0.2, 0.25]].map(turned), toward, WHITE, REFLECTOR);
    pen.face(...[[-0.62, 0.2], [0.62, 0.2], [0, 1.1]].map((q) => pen.vertex(turned(q), toward, WHITE, REFLECTOR)));
  }
}

/* ---------- Chunks ---------- */

const plans = new WeakMap(); // map -> its places and the plans for desktops and phones
function planFor(map, ground, compact) {
  const own = plans.get(map);
  return (own[compact ? "compact" : "desktop"] ??= planInterchangeDetail(map, ground, compact, own.spots));
}

/**
 * Add the roadsides of the motorways to the close-up `batch` (Prisms in region.js)
 * of a chunk. Returns the number of vertices, 0 at once for chunks further away.
 */
export function addInterchangeDetail(batch, chunk, map, ground, compact = false) {
  if (!plans.has(map)) plans.set(map, { spots: motorwaySpots(map) });
  const reaches = plans.get(map).spots.some(
    ({ x, z }) =>
      Math.hypot(
        x - clamp(x, chunk.x, chunk.x + SIZE[0]),
        z - clamp(z, chunk.z, chunk.z + SIZE[1]),
      ) < INTERCHANGE_REACH,
  );
  if (!reaches) return 0;
  const plan = planFor(map, ground, compact),
    look = compact ? LOOK.compact : LOOK.desktop,
    budget = compact ? INTERCHANGE_BUDGET.compact : INTERCHANGE_BUDGET.desktop;
  const own = ({ x, z }) =>
    x >= chunk.x && x < chunk.x + SIZE[0] && z >= chunk.z && z < chunk.z + SIZE[1];
  const middle = ({ line, from, to }) => line.at((from + to) / 2);
  let count = 0;
  /** Add a shape if it fits below `limit` vertices. */
  function add(limit, draw) {
    const pen = createPen();
    draw(pen);
    if (count + pen.vertices.length > limit) return false;
    count += pen.vertices.length;
    const at = pen.vertices.map((v) => batch.push(...v));
    for (const i of pen.index) batch.index.push(at[i]);
    return true;
  }
  for (const q of plan.gantries.filter(own)) add(budget, (pen) => drawGantry(pen, q, ground));
  for (const q of plan.boards.filter(own)) add(budget, (pen) => drawChevron(pen, q, ground));
  // The first piece that does not fit ends them, so that they thin out from afar.
  for (const q of plan.rails.filter((r) => own(middle(r))))
    if (!add(budget, (pen) => (q.median ? drawMedian(pen, q, ground, look) : drawRail(pen, q, ground, look, compact)))) break;
  return count;
}
