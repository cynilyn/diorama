import * as T from "three";
import {
  ACCESS_COST, HALF as WALK_HALF, accessCost, createApproachIndex, drawAccess, planAccess,
} from "./shop-access.js";
import { shopTypes } from "./specialty-shops.js";
import { SHOP_REACH, createStreetReach } from "./street-reach.js";

// Paved forecourts before the specialty shops: pavers with a coloured band and a kerb
// towards the road, mats or steps at the doors and a few things to sit on or look at.
// They follow the terrain, join the mesh that the chunk has anyway and stay clear of
// roads, buildings and whatever else stands on the ground. Without room there is none.

/** Most vertices that all forecourts of a chunk may add together. */
export const PAVEMENT_CAP = { desktop: 3600, compact: 1000 };
/** Share of the cap for the paving itself; doors and furniture take what is left. */
const PAVED_SHARE = { desktop: 0.78, compact: 0.68 };
/** Metres from the wall to the kerb, the deepest that fits. */
const DEPTHS = [4.8, 4.2, 3.6, 3, 2.4, 2];
/** Metres along the wall and across it that one paver may measure, finest first. */
const PAVERS = { desktop: [1.5, 2, 3, 4.5], compact: [3, 4.5, 6] };
const LONGEST = { desktop: 6, compact: 8 }; // metres of a strip before it is cut
// Units above the terrain. Lane markings and the paving of a walk stay below 0.0005 on
// the road, and the paint of a crossing lies at 0.0007. A raised pavement adds up to
// 0.00165 to these.
const LIFT = 0.0022,
  DECAL = 0.0005; // more for each thing that lies on the pavers
// Metres across the forecourt.
const SHADE = 0.5, // darker pavers at the foot of the wall
  BAND = 0.45,
  KERB = 0.3;
const SIDE_GAP = 0.1, // kept free beside and before a forecourt
  FRONT_GAP = 0.6;
const FURNISHED = 3.6, // least depth with furniture at the kerb, and with a board as well
  ROOMY = 4.2;
const SOLID = -1; // code of the `facade` attribute, see buildingMaterial()

// The shop fronts of specialty-shops.js: where the door is, metres from the end of the
// front that has it, and how far its threshold reaches before the wall.
const DOOR = [0.35, 1.75],
  THRESHOLD = 0.7,
  THRESHOLD_TOP = 0.1;
const CLEAR = 0.9, // metres beside a door without furniture
  PASSAGE = 1; // metres kept free before the end of a walk

const tone = (hex) => new T.Color(hex);
const tones = (list) => list.map(tone);
// Two pavers and the band. Neighbouring shops share one of these.
const pavings = [
  ["#b3afa5", "#a5a198", "#8f5f4e"], // granite and brick
  ["#bcad98", "#af9f8a", "#6f7672"], // sandstone and slate
  ["#abb1ae", "#9ea5a2", "#a5805a"], // cool grey and ochre
].map(tones);
const C = {
  kerb: tone("#d6d1c4"),
  side: tone("#a39e92"),
  step: tone("#b9b5aa"),
  rim: tone("#8b877d"),
  mat: tone("#3f4542"),
  wood: tone("#8d6848"),
  leg: tone("#4a4e4d"),
  frame: tone("#6e523a"),
  panel: tone("#2e3835"),
};
const pots = tones(["#77736a", "#8a5a48", "#5d6b66"]),
  leaves = tones(["#5f7d4a", "#73905a", "#4f6f47"]);
// What a shop may put outside. The second thing is only there now and then.
const outside = {
  cafe: ["bench", "board"],
  convenience: ["planter"],
  bakery: ["board", "planter"],
  pizza: ["planter", "board"],
  "garden cafe": ["bench", "planter"],
  showroom: ["planter", "planter"],
  hotel: ["planter", "planter"],
  "ice cream": ["bench", "board"],
  florist: ["planter"],
  books: ["bench", "planter"],
};

function hash(x, z) {
  const n = Math.sin(x * 83.1 + z * 197.9) * 27183.2818;
  return n - Math.floor(n);
}
/** 1 or -1: the end of a front with the door, as addFront() in specialty-shops.js picks it. */
export function doorWay({ x, z }, type) {
  const n = Math.sin((x + type) * 91.7 + z * 247.3) * 24634.6345;
  return n - Math.floor(n) < 0.5 ? 1 : -1;
}

// ---------------------------------------------------------------------- Room

/** From the map to [metres along a wall, metres before it], and back. */
const toWall = ({ a, ux, uz, nx, nz }, unit) => ([x, z]) => {
  const dx = (x - a[0]) * unit,
    dz = (z - a[1]) * unit;
  return [dx * ux + dz * uz, dx * nx + dz * nz];
};
const toMap = ({ a, ux, uz, nx, nz }, unit) => (s, out) => [
  a[0] + (s * ux + out * nx) / unit,
  a[1] + (s * uz + out * nz) / unit,
];

/** Whether a segment enters the rectangle [s0, s1, o0, o1]. */
function enters([s, o], [t, q], [s0, s1, o0, o1]) {
  let from = 0,
    to = 1;
  for (const [p, d, low, high] of [[s, t - s, s0, s1], [o, q - o, o0, o1]]) {
    if (Math.abs(d) < 1e-9) {
      if (p <= low || p >= high) return false;
      continue;
    }
    const u = (low - p) / d,
      v = (high - p) / d;
    from = Math.max(from, Math.min(u, v));
    to = Math.min(to, Math.max(u, v));
  }
  return from < to;
}
function within(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      inside = !inside;
  return inside;
}
/** Whether an outline, already seen from the wall, shares ground with a rectangle. */
const overlaps = (outline, box) =>
  outline.some((p, i) => enters(p, outline[(i + 1) % outline.length], box)) ||
  within(outline, (box[0] + box[1]) / 2, (box[2] + box[3]) / 2);
// The wall itself is at 0, so its own building only counts where a wing sticks out.
const footprint = (s0, s1, depth, more = 0) => [
  s0 - SIDE_GAP - more, s1 + SIDE_GAP + more, 0.2 - more, depth + FRONT_GAP + more,
];

const solidGround = new Set(["water", "pitch", "playground"]);
/**
 * Index everything on the map that a forecourt must not cover, except for car roads,
 * which createRoadIndex() knows. The result tells whether something is in the way of
 * the ground from s0 to s1 metres along a wall and `depth` metres before it. Its
 * `approach` finds the street, see createApproachIndex(), and `served` tells whether a
 * front has one near it at all.
 */
export function createObstacleIndex({ buildings = [], areas = [], roads = [], streams = [] }, unit) {
  const cells = new Map(); // of one unit
  const key = (i, j) => (i + 1024) * 4096 + j + 1024;
  function cellsOf(p, margin, visit) {
    const xs = p.map((q) => q[0]),
      zs = p.map((q) => q[1]);
    for (let i = Math.floor(Math.min(...xs) - margin); i <= Math.floor(Math.max(...xs) + margin); i++)
      for (let j = Math.floor(Math.min(...zs) - margin); j <= Math.floor(Math.max(...zs) + margin); j++)
        visit(key(i, j));
  }
  function put(item, margin = 0) {
    const xs = item.p.map((q) => q[0]),
      zs = item.p.map((q) => q[1]);
    item.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    cellsOf(item.p, margin, (k) => {
      if (cells.has(k)) cells.get(k).push(item);
      else cells.set(k, [item]);
    });
  }
  for (const { p } of buildings) put({ p });
  for (const { kind, rings } of areas) if (solidGround.has(kind)) put({ p: rings[0] });
  const lines = [
    ...roads.filter((r) => r.kind === "rail" && !r.bridge).map(({ p, w }) => ({ p, near: Math.max(4.5, w / 2) })),
    ...streams.map(({ p, w }) => ({ p, near: w / 2 })),
  ];
  for (const { p, near } of lines)
    for (let i = 1; i < p.length; i++) put({ p: [p[i - 1], p[i]], near }, near / unit);

  const blocked = (front, s0, s1, depth) => {
    const spot = toMap(front, unit),
      local = toWall(front, unit),
      found = new Set();
    const ground = [spot(s0, 0), spot(s1, 0), spot(s1, depth), spot(s0, depth)],
      xs = ground.map((q) => q[0]),
      zs = ground.map((q) => q[1]),
      box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    cellsOf(ground, 1 / unit, (k) => cells.get(k)?.forEach((item) => found.add(item)));
    return [...found].some(({ p, near, box: b }) => {
      // footprint() is no more than this larger than the ground, whichever way the wall runs.
      const r = (SIDE_GAP + FRONT_GAP + 0.2 + 2 * (near ?? 0)) / unit;
      if (b[0] > box[1] + r || b[1] < box[0] - r || b[2] > box[3] + r || b[3] < box[2] - r) return false;
      const seen = p.map(local);
      return near === undefined
        ? overlaps(seen, footprint(s0, s1, depth))
        : enters(seen[0], seen[1], footprint(s0, s1, depth, near));
    });
  };
  const near = createStreetReach(roads, unit, SHOP_REACH);
  return Object.assign(blocked, {
    approach: createApproachIndex(roads, unit),
    served(front) {
      const spot = toMap(front, unit);
      return near([spot(front.mid - front.half, 0), spot(front.mid + front.half, 0)]);
    },
  });
}

/**
 * Where there is room: { site, front, s0, s1, depth, slots } for the sites that
 * addSpecialtyShops() returned, in their order. A forecourt runs along the whole wall,
 * along its row of shops, or lies before single shops, whichever paves the most.
 * `paved` is that of createRoadIndex(), `blocked` that of createObstacleIndex(), and
 * `taken(x, z, metres)` tells about anything else near a point of the map.
 */
export function planPavement(sites, { unit, paved = () => false, blocked = () => false, taken = () => false }) {
  const laid = [];
  function fits(front, s0, s1, depth) {
    const spot = toMap(front, unit);
    // Each line sees roads up to 1.2 m from it.
    for (let out = 0.7; ; out += 1) {
      const o = Math.min(out, depth - 0.3);
      if (paved(...spot(s0, o), ...spot(s1, o))) return false;
      if (o < out) break;
    }
    if (blocked(front, s0, s1, depth)) return false;
    const local = toWall(front, unit);
    if (laid.some(({ outline }) => overlaps(outline.map(local), footprint(s0, s1, depth)))) return false;
    // A grid of 1.5 m, whose points answer for all that lies between them.
    const along = Math.ceil((s1 - s0) / 1.5),
      across = Math.ceil(depth / 1.5);
    for (let i = 0; i <= along; i++)
      for (let j = 0; j <= across; j++)
        if (taken(...spot(s0 + ((s1 - s0) * i) / along, (depth * j) / across), 1.1)) return false;
    return true;
  }
  for (const site of sites) {
    // Paving at the back of a building, far from its street, would be an island in the grass.
    if (!site.open || blocked.served?.(site.front) === false) continue;
    const { front } = site,
      slots = [{ type: site.type, mid: front.mid, half: front.half }, ...site.more];
    const around = (list) => [
      Math.max(0.15, Math.min(...list.map((o) => o.mid - o.half)) - 0.4),
      Math.min(front.length - 0.15, Math.max(...list.map((o) => o.mid + o.half)) + 0.4),
      list,
    ];
    let best = [],
      most = 0;
    for (const spans of [
      [[0.15, front.length - 0.15, slots]],
      [around(slots)],
      slots.map((slot) => around([slot])),
    ]) {
      const option = spans
        .map(([s0, s1, own]) => ({
          site, front, s0, s1, slots: own,
          depth: DEPTHS.find((d) => fits(front, s0, s1, d)) ?? 0,
        }))
        .filter((o) => o.depth);
      const size = option.reduce((sum, o) => sum + (o.s1 - o.s0) * o.depth, 0);
      if (size > most + 1e-6) [best, most] = [option, size];
    }
    const spot = toMap(front, unit);
    for (const { s0, s1, depth, ...rest } of best)
      laid.push({
        ...rest, s0, s1, depth,
        outline: [spot(s0, 0), spot(s1, 0), spot(s1, depth), spot(s0, depth)],
      });
  }
  return laid;
}

// ------------------------------------------------------------------- Drawing

/** How a forecourt is divided: pavers along and across, and pieces of its strips. */
function gridOf({ s0, s1, depth }, paver, device) {
  const start = device === "compact" ? 0 : SHADE,
    end = depth - KERB - BAND;
  const cols = Math.max(1, Math.round((s1 - s0) / paver)),
    rows = Math.max(1, Math.round((end - start) / paver)),
    pieces = Math.ceil((s1 - s0) / LONGEST[device]);
  // Band, kerb and its face, on desktop also the shade; and a face at both ends.
  const strips = device === "compact" ? 3 : 4;
  return { start, end, cols, rows, pieces, vertices: 4 * (cols * rows + strips * pieces + 2) };
}

/** Draws in metres along and before one wall. Heights count from the pavers. */
function pen(batch, front, { ground, unit, vertical }) {
  const { ux, uz, nx, nz } = front,
    spot = toMap(front, unit);
  const on = (s, out, lift = LIFT) => {
    const [x, z] = spot(s, out);
    return [x, ground(x, z) + lift, z];
  };
  /** Four corners in turn, wound to agree with the normal, each with its colour. */
  function quad(corners, normal, colors) {
    const [p, q, r] = corners,
      e = q.map((n, i) => n - p[i]),
      f = r.map((n, i) => n - p[i]);
    const facing =
      (e[1] * f[2] - e[2] * f[1]) * normal[0] +
      (e[2] * f[0] - e[0] * f[2]) * normal[1] +
      (e[0] * f[1] - e[1] * f[0]) * normal[2];
    const points = corners.map((c, i) => [c, Array.isArray(colors) ? colors[i] : colors]);
    if (facing < 0) points.reverse();
    const [k] = points.map(([c, color]) => batch.push(...c, ...normal, color, 0, 0, SOLID));
    batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** On the ground. `inner` is the colour towards the wall. */
  function flat(s0, s1, o0, o1, color, { inner = color, layer = 0 } = {}) {
    const lift = LIFT + layer * DECAL;
    quad(
      [on(s0, o0, lift), on(s1, o0, lift), on(s1, o1, lift), on(s0, o1, lift)],
      [0, 1, 0], [inner, inner, color, color],
    );
  }
  /** The face of the edge from one point to another, down into the terrain. */
  function edge(from, to, normal, color) {
    quad([on(...from, -LIFT), on(...to, -LIFT), on(...to), on(...from)], normal, color);
  }
  /**
   * A block around s, o with half sizes ls, lo. Its top may be smaller by ts and to.
   * The height of the pavers in its middle counts for all of it.
   */
  function box({ s, o, ls, lo, y0 = -0.2, y1, ts = 0, to = 0 }, wall, roof = wall) {
    const base = on(s, o)[1];
    const at = (i, j, top) => {
      const [x, z] = spot(s + i * (ls - (top ? ts : 0)), o + j * (lo - (top ? to : 0)));
      return [x, base + (top ? y1 : y0) * vertical, z];
    };
    for (const [i, j, leans] of [[1, 0, ts], [-1, 0, ts], [0, 1, to], [0, -1, to]]) {
      const [p, q] = i ? [[i, -1], [i, 1]] : [[-1, j], [1, j]];
      const [level, up] = leans ? [0.8, 0.6] : [1, 0];
      quad(
        [at(...p, false), at(...q, false), at(...q, true), at(...p, true)],
        [(i * ux + j * nx) * level, up, (i * uz + j * nz) * level], wall,
      );
    }
    quad([at(-1, -1, true), at(1, -1, true), at(1, 1, true), at(-1, 1, true)], [0, 1, 0], roof);
  }
  return { on, spot, quad, flat, edge, box, out: [nx, 0, nz], along: [ux, 0, uz], perMetre: 1 / unit };
}

function drawPaving(p, { s0, s1, depth }, { start, end, cols, rows, pieces }, [light, dark, accent]) {
  const { flat, edge, out, along } = p;
  const wide = (s1 - s0) / cols,
    deep = (end - start) / rows;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++)
      flat(s0 + i * wide, s0 + (i + 1) * wide, start + j * deep, start + (j + 1) * deep, (i + j) % 2 ? dark : light);
  const shade = light.clone().multiplyScalar(0.62);
  for (let i = 0; i < pieces; i++) {
    const [a, b] = [i, i + 1].map((n) => s0 + ((s1 - s0) * n) / pieces);
    if (start) flat(a, b, 0, start, light, { inner: shade });
    flat(a, b, end, depth - KERB, accent);
    flat(a, b, depth - KERB, depth, C.kerb);
    edge([a, depth], [b, depth], out, C.side);
  }
  edge([s0, 0], [s0, depth], along.map((n) => -n), C.side);
  edge([s1, 0], [s1, depth], along, C.side);
}

const STEP_COST = 20,
  MAT_COST = 8,
  TREAD = 0.35;
const COST = {
  desktop: { planter: 64, bench: 64, board: 28 },
  compact: { planter: 44, bench: 24, board: 28 },
};
const HALF = { planter: 0.65, bench: 0.75, board: 0.28 }; // metres along the wall

/** A darker patch on the pavers, where things stand. */
const contact = (p, s, o, ls, lo, color) => p.flat(s - ls, s + ls, o - lo, o + lo, color, { layer: 1 });
const drawings = {
  planter(p, s, o, n, shade, compact) {
    contact(p, s, o, 0.8, 0.36, shade);
    p.box({ s, o, ls: 0.65, lo: 0.24, y1: 0.45 }, pots[Math.floor(n * 3)], C.leg);
    const shrub = (at, ls, y1, color) =>
      p.box({ s: at, o, ls, lo: 0.22, y0: 0.42, y1, ts: ls * 0.4, to: 0.1 }, color);
    const green = Math.floor(n * 31);
    if (compact) shrub(s, 0.58, 0.95, leaves[green % 3]);
    else {
      shrub(s - 0.3, 0.3, 0.85 + 0.25 * n, leaves[green % 3]);
      shrub(s + 0.31, 0.28, 1.05 - 0.2 * n, leaves[(green + 1) % 3]);
    }
  },
  bench(p, s, o, n, shade, compact) {
    contact(p, s, o, 0.85, 0.32, shade);
    if (!compact)
      for (const side of [-0.55, 0.55]) p.box({ s: s + side, o, ls: 0.06, lo: 0.17, y1: 0.38 }, C.leg);
    p.box({ s, o, ls: 0.75, lo: 0.22, y0: compact ? -0.2 : 0.36, y1: 0.46 }, C.wood);
  },
  // A standing board without any writing.
  board(p, s, o, n, shade) {
    contact(p, s, o, 0.36, 0.28, shade);
    const [ls, lo, to, y1] = [0.28, 0.2, 0.16, 0.85];
    p.box({ s, o, ls, lo, y0: 0, y1, to }, C.frame);
    // The panel lies just before the leaning face.
    const base = p.on(s, o)[1];
    const at = (side, t) => {
      const [x, z] = p.spot(s + side * (ls - 0.05), o + lo - to * t + 0.02);
      return [x, base + y1 * t * p.vertical, z];
    };
    p.quad([at(-1, 0.14), at(1, 0.14), at(1, 0.92), at(-1, 0.92)], p.out, C.panel);
  },
};

/**
 * Pave the ground before the shops that addSpecialtyShops() returned, never beyond
 * PAVEMENT_CAP. `survey(building, front)` gives its foot and rise; for the rest see
 * planPavement(). Returns the forecourts as `patches`, what stands on them as `props`
 * { kind, x, z }, the ways from the doors to the street as `walks`, see planAccess(),
 * and `covers(x, z, margin)`, which tells in units whether a point lies on a forecourt or
 * a walk, so that no tree grows there.
 */
export function addShopPavement(batch, sites, survey, { ground, unit, vertical, compact = false, ...room }) {
  const device = compact ? "compact" : "desktop",
    cap = PAVEMENT_CAP[device];
  const begin = batch.position.length / 3;
  const left = () => cap - (batch.position.length / 3 - begin);

  // Every forecourt that fits gets large pavers. What is left refines them in order, and
  // the shops that a shortcut shows come first.
  let spare = cap * PAVED_SHARE[device];
  const coarse = [];
  for (const patch of planPavement(sites, { unit, ...room })) {
    const { vertices } = gridOf(patch, PAVERS[device].at(-1), device);
    if (vertices > spare) continue;
    spare -= vertices;
    coarse.push({ patch, vertices });
  }
  // Doors and their walks to the street matter more than small pavers.
  const doors = coarse.reduce((sum, { patch }) => sum + patch.slots.length, 0),
    entrances = doors * (ACCESS_COST[device] + MAT_COST + STEP_COST);
  spare = Math.max(0, Math.min(spare, spare + cap * (1 - PAVED_SHARE[device]) - entrances));
  const patches = [];
  for (const { patch, vertices } of coarse) {
    const grid = PAVERS[device]
      .map((size) => gridOf(patch, size, device))
      .find((g) => g.vertices - vertices <= spare);
    spare -= grid.vertices - vertices;
    const { x, z } = patch.site;
    const paving = pavings[Math.floor(hash(Math.floor(x / 1.5), Math.floor(z / 1.5)) * pavings.length)];
    const p = { ...pen(batch, patch.front, { ground, unit, vertical }), vertical };
    drawPaving(p, patch, grid, paving);
    patches.push({ ...patch, p, shade: paving[1].clone().multiplyScalar(0.6) });
  }

  // `u` counts from the end of a front that has the door.
  const fronts = patches.flatMap((patch) =>
    patch.slots.map((slot) => {
      const way = doorWay(patch.site, slot.type);
      return { ...patch, slot, along: (u) => slot.mid + way * (u - slot.half) };
    }),
  );
  const walks = [];
  /** The way from behind the mat to the raised pavement, or down to the ground. */
  function drawWalk({ p, front, outline, depth, s0, s1 }, s, from) {
    const a = s - WALK_HALF,
      b = s + WALK_HALF;
    if (a < s0 || b > s1) return;
    const { blocked, taken = () => false } = room,
      local = toWall(front, unit);
    const others = [...patches, ...walks]
      .filter((o) => o.outline !== outline)
      .map((o) => o.outline.map(local));
    const free = (o0, o1) => {
      // Someone has to get past the end of the walk as well.
      if (blocked?.(front, a, b, o1 - FRONT_GAP + PASSAGE)) return false;
      if (others.some((o) => overlaps(o, [a, b, o0, o1]))) return false;
      const count = Math.ceil(o1 - o0);
      for (let i = 1; i <= count; i++)
        for (const u of [a, s, b])
          if (taken(...p.spot(u, o0 + ((o1 - o0) * i) / count), 0.4)) return false;
      return true;
    };
    const street = blocked?.approach?.(front, s, depth) ?? { sidewalk: Infinity, road: Infinity },
      plan = planAccess(depth, street, free);
    if (!plan || left() < accessCost(depth, plan, compact)) return;
    drawAccess(p, { s, from, depth, ...plan }, { lift: LIFT, decal: DECAL, compact });
    walks.push({
      front, s, depth, ...plan,
      outline: [p.spot(a, depth), p.spot(b, depth), p.spot(b, plan.end), p.spot(a, plan.end)],
    });
  }
  /** Steps where the threshold is high above the pavers, then a mat in its frame. */
  function drawDoor(own) {
    const { p, site, depth, along } = own;
    const { foot, rise } = survey(site.building, site.front),
      middle = (DOOR[0] + DOOR[1]) / 2,
      s = along(middle),
      half = (DOOR[1] - DOOR[0]) / 2;
    const drop = (foot + (rise + THRESHOLD_TOP) * vertical - p.on(s, THRESHOLD)[1]) / vertical;
    const most = Math.min(3, Math.floor((depth - THRESHOLD - CLEAR) / TREAD));
    const steps = drop > 0.2 ? Math.min(most, Math.max(1, Math.round(drop / 0.18) - 1)) : 0;
    if (left() < steps * STEP_COST + MAT_COST) return;
    for (let i = 0; i < steps; i++)
      p.box(
        {
          s, o: THRESHOLD + (i + 0.5) * TREAD, ls: half + 0.1, lo: TREAD / 2,
          y1: (drop * (steps - i)) / (steps + 1),
        },
        C.step,
      );
    const from = THRESHOLD + steps * TREAD + 0.06;
    p.flat(s - 0.68, s + 0.68, from, from + 0.7, C.rim, { layer: 1 });
    p.flat(s - 0.58, s + 0.58, from + 0.09, from + 0.61, C.mat, { layer: 2 });
    drawWalk(own, s, from + 0.7);
  }
  // One door of every forecourt comes first, so that a small budget leaves none without.
  const isFirst = ({ slot, slots }) => slot === slots[0];
  for (const front of fronts) if (isFirst(front)) drawDoor(front);
  for (const front of fronts) if (!isFirst(front)) drawDoor(front);

  // Furniture stands at the kerb, or beside the shop window in the case of a board, so
  // that a way as wide as two people stays free between them. Doors stay clear.
  const props = [];
  function furnish({ p, site, slot, depth, along, shade }, turn) {
    const kind = outside[shopTypes[slot.type].name][turn];
    const n = hash(site.x + slot.type, site.z + turn);
    if (!kind || (turn && n > 0.6)) return;
    if (depth < (kind === "board" ? ROOMY : FURNISHED) || left() < COST[device][kind]) return;
    const half = HALF[kind],
      first = DOOR[1] + CLEAR + half,
      last = 2 * slot.half - 0.3 - half;
    // The first thing stands towards the door and the second at the far end.
    const u = kind === "board" ? first : turn ? last : first + 0.3 * n;
    if (u > last || (turn && last - first < 2.4)) return;
    const s = along(u),
      o = kind === "board" ? 1.35 : depth - 0.65;
    drawings[kind](p, s, o, n, shade, compact);
    const [x, z] = p.spot(s, o);
    props.push({ kind, x, z });
  }
  for (const turn of [0, 1]) for (const front of fronts) furnish(front, turn);

  const areas = [
    ...patches,
    ...walks.map(({ front, s, end }) => ({ front, s0: s - WALK_HALF, s1: s + WALK_HALF, depth: end })),
  ].map(({ front, s0, s1, depth }) => ({ local: toWall(front, unit), s0, s1, depth }));
  return {
    patches: patches.map(({ site, front, s0, s1, depth }) => ({ site, front, s0, s1, depth })),
    props,
    walks,
    covers: (x, z, margin = 0) =>
      areas.some(({ local, s0, s1, depth }) => {
        const [s, out] = local([x, z]),
          m = margin * unit;
        return s > s0 - m && s < s1 + m && out > -m && out < depth + m;
      }),
  };
}
