// Fuller planting for the regional map: more trees in the gaps of woods, parks, lawns and
// streets, and low clusters of shrubs, grass and flowers after src/streetscape/planting.js.
// The trees join the groves that region.js draws anyway, grass and flowers the chunk's own
// mesh. Shrubs are instances, see mini-bush.js. The same chunk always gets the same plants.
import * as T from "three";
import { LAWN, NONE, PAVED } from "./yard-cover.js";

const { clamp, lerp, smoothstep } = T.MathUtils;
const TAU = Math.PI * 2;

/**
 * Most a chunk may gain: trees of the far canopy, those of the close-up without and within its
 * woods, those of the open country, shrubs, vertices of low plants.
 */
export const greenBudget = (compact) =>
  compact
    ? { far: 36, near: 560, woods: 1700, wild: 90, shrubs: 900, vertices: 2500 }
    : { far: 110, near: 4400, woods: 6200, wild: 900, shrubs: 6400, vertices: 16000 };
/** How deep a tree of the woods stands in the bushes around it, in radii of its crown. */
export const SUNK = 0.34;
/** Up to which slope plants hold on, with heights as drawn, 1.65 times as large: trees on 50 degrees, as on any mountain here, and bushes on 42. */
const STEEP = { tree: 2, bush: 1.5, reed: 3 };
/** Rounds in which woods are planted, and how much closer trees may stand from the second on, so that their crowns meet. */
const WOODS = { rounds: 6, closer: 0.7 };
/** Share of the trees of a close-up that the yards between buildings may take. */
const YARDS = 0.7;
/** The same for second rows along the streets, which come first. */
const VERGES = 0.16;
/** Up to which share the thickets along motorways may add to them. */
const ROADSIDES = 0.27;
/** Up to which share those along footpaths may add to them. */
const WALKS = 0.42;
/** Up to which share the belts around works, schools and hospitals may add to both. */
const BELTS = 0.55;
/** Land with a belt of trees inside its border. */
const fenced = new Set(["industrial", "school", "hospital"]);
/** Shares for the banks of streams and the shrubs of open country, and up to which the rims of beds may add. */
const BANKS = 0.35,
  WEEDS = 0.3,
  RAILSIDE = 0.25, // of the shrubs, on the strips beside a railway
  RIMS = 0.75;
/** How green the planting mask of region.js is on lawns and in parks at least, but not among houses. */
const GREEN = 0.3,
  EDGE = 1.8; // metres that a shrub keeps from the edge of a lawn
/** Shares of the places at the edge of a wood that hold a young tree and bushes, which close it like a hedge. */
const FRINGE = { trees: 0.25, shrubs: 0.65, tries: 5 };
/**
 * Open grass, by its green in the planting mask, where animals or a scythe keep the bushes down: the share of the
 * usual trees, how often a tuft with flowers stands there, and how often one is a bush, alone, in a thicket and on the
 * lawn behind a house.
 */
const MEADOW = { from: 0.5, to: 0.7, trees: 0.16, tufts: 0.34, bush: 0.02, thicket: 0.22, garden: 0.09 };
/**
 * Tended ground of a Korean town, a park or the ground of a school, where the grass is mown and bushes stand in groups:
 * the green in the planting mask from which on a lawn is a park, the share of the usual trees, how often a tuft with
 * flowers stands there, and how often one is a bush, alone and in a group.
 */
const TENDED = { from: 0.9, park: { trees: 0.75, tufts: 0.2, bush: 0.02, thicket: 0.3 }, school: { trees: 0.3, tufts: 0.05, bush: 0, thicket: 0.2 } };
/** Metres kept clear beyond the edge of a carriageway, and around a junction. */
export const CLEAR = { tree: 4, low: 7, path: 1.5, water: 2, treeNode: 14, lowNode: 12 };

const CELL = 1, // side of the squares that sort the map, in units
  REACH = 0.1; // added to the 0.2 unit margin of every box
const hard = new Set(["water", "pitch", "playground", "sand"]);
const barren = new Set(["water", "pitch", "playground"]); // to all plants, whoever places them
/** How much of its radius a crown keeps off such ground. It may hang over water, but over no court. */
const overhang = (kind) => (kind === "pitch" || kind === "playground" ? 1 : 0.5);
const open = new Set(["farmland", "military"]); // no street trees along these
const streets = { primary: 0.19, secondary: 0.17, tertiary: 0.16, minor: 0.2 }; // tree spacing
const thickets = { step: 0.06, rows: [7, 13, 19] }; // along motorways: units, and metres from the lanes

const part = (n) => n - Math.floor(n);
const TRUNK = 1.5, // metres from a tree to ground that it has to leave alone
  ROOM = 0.5; // the same from any plant to ground where nothing grows
const hash = (x, z) => part(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
/** Drifts from 0 to 1 that gather plants into loose groups about 100 m across. */
const drift = (x, z) =>
  0.5 + (Math.sin(x * 7.3 + z * 2.1) + Math.sin(z * 9.1 - x * 3.7) + Math.sin(x * 4.3 + z * 5.9 + 2)) / 6;

// Millions of times for one view, so without arrays or Math.hypot(), which is slow.
function toSegment(x, z, p, q) {
  const dx = q[0] - p[0],
    dz = q[1] - p[1],
    t = clamp(((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
    ex = x - p[0] - t * dx,
    ez = z - p[1] - t * dz;
  return Math.sqrt(ex * ex + ez * ez);
}
function nearLine(p, x, z, distance) {
  for (let i = 1; i < p.length; i++) if (toSegment(x, z, p[i - 1], p[i]) < distance) return true;
  return false;
}
function inside(rings, x, z) {
  let odd = false;
  for (const p of rings)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > z !== p[j][1] > z &&
        x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
        odd = !odd;
  return odd;
}
/** The outlines that keep plants off an area. A track may be a ring, and nothing grows inside it. */
const outlines = ({ kind, rings }) => (kind === "pitch" ? rings.slice(0, 1) : rings);
const touches = (rings, x, z, r) =>
  inside(rings, x, z) ||
  rings.some((p) => nearLine(p, x, z, r) || toSegment(x, z, p[p.length - 1], p[0]) < r);

/**
 * `free(x, z, r, low, street)`: whether a plant of radius `r` keeps clear of the mapped city.
 * `free.junction(x, z)`: whether a place is in the middle of a junction, though maybe on no road,
 * as between two carriageways that cross two others.
 * `free.barren(x, z, r)`: whether it is on a pitch, a playground, water or the land of a railway,
 * where nothing grows.
 * Plants with rules of their own, such as street trees and the shrubs along a bed, ask it too.
 */
export function createGuard(map, unit) {
  const cells = new Map();
  const key = (i, j) => i * 4096 + j;
  function put([x0, x1, z0, z1], blocks) {
    const entry = { box: [x0 - REACH, x1 + REACH, z0 - REACH, z1 + REACH], blocks };
    for (let i = Math.floor(entry.box[0] / CELL); i <= Math.floor(entry.box[1] / CELL); i++)
      for (let j = Math.floor(entry.box[2] / CELL); j <= Math.floor(entry.box[3] / CELL); j++) {
        const k = key(i, j);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(entry);
      }
  }
  for (const { p, box } of map.buildings) put(box, (x, z, r) => touches([p], x, z, r + 1 / unit));
  for (const area of map.areas) {
    const { kind, box } = area,
      rings = outlines(area);
    if (hard.has(kind) || map.railways?.has(area))
      put(box, (x, z, r) => touches(rings, x, z, r * overhang(kind) + (kind === "water" ? CLEAR.water / unit : 0)));
    else if (open.has(kind)) put(box, (x, z, r, low, street) => street && inside(rings, x, z));
  }
  for (const { p, w, box } of map.streams)
    put(box, (x, z, r) => nearLine(p, x, z, r * 0.5 + (w / 2 + CLEAR.water) / unit));

  const bare = new Map(); // those areas by cell
  for (const area of map.areas) {
    const { kind, box: [x0, x1, z0, z1] } = area,
      rings = outlines(area);
    if (!barren.has(kind) && !map.railways?.has(area)) continue;
    for (let i = Math.floor((x0 - REACH) / CELL); i <= Math.floor((x1 + REACH) / CELL); i++)
      for (let j = Math.floor((z0 - REACH) / CELL); j <= Math.floor((z1 + REACH) / CELL); j++)
        bare.set(key(i, j), [...(bare.get(key(i, j)) ?? []), { rings, x0, x1, z0, z1, share: overhang(kind) }]);
  }
  const onBarren = (x, z, r) => {
    return Boolean(bare.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))?.some((o) => {
      const reach = r * o.share + ROOM / unit;
      return x > o.x0 - reach && x < o.x1 + reach && z > o.z0 - reach && z < o.z1 + reach && touches(o.rings, x, z, reach);
    }));
  };

  const nodes = new Map();
  for (const { p, w, kind, box } of map.roads) {
    // A crown may reach over the pavement, but never over the lanes.
    put(box, (x, z, r, low) => {
      const clear = kind === "path" ? CLEAR.path : low ? CLEAR.low : CLEAR.tree;
      return nearLine(p, x, z, w / 2 / unit + Math.max(clear / unit, low ? 0 : r));
    });
    if (["path", "service", "rail", "runway"].includes(kind)) continue;
    p.forEach(([x, z], i) => {
      const k = Math.round(x * 1000) * 1e6 + Math.round(z * 1000),
        node = nodes.get(k) ?? { x, z, w: 0, arms: 0 };
      node.arms += i && i < p.length - 1 ? 2 : 1;
      node.w = Math.max(node.w, w);
      nodes.set(k, node);
    });
  }
  // Drivers see across the corners of every junction.
  for (const { x: a, z: b, w, arms } of nodes.values())
    if (arms > 2)
      put([a - 0.2, a + 0.2, b - 0.2, b + 0.2], (x, z, r, low) =>
        Math.hypot(x - a, z - b) < r + (w / 2 + (low ? CLEAR.lowNode : CLEAR.treeNode)) / unit);

  const joints = new Map(); // junctions by cell
  for (const node of nodes.values()) {
    if (node.arms <= 2) continue;
    const k = key(Math.floor(node.x / CELL), Math.floor(node.z / CELL));
    joints.set(k, [...(joints.get(k) ?? []), node]);
  }
  function junction(x, z) {
    let around = 0;
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const o of joints.get(key(Math.floor(x / CELL) + i, Math.floor(z / CELL) + j)) ?? []) {
          const metres = Math.sqrt((x - o.x) ** 2 + (z - o.z) ** 2) * unit;
          if (metres < o.w / 2 + 6) return true;
          if (metres < 26) around++;
        }
    return around > 2;
  }

  return Object.assign((x, z, r, low = false, street = false) =>
    !cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)))?.some(
      ({ box: b, blocks }) =>
        x > b[0] && x < b[1] && z > b[2] && z < b[3] && blocks(x, z, r, low, street),
    ), { junction, barren: onBarren });
}

/** Remembers trees, so that new ones only fill the gaps between them. */
function spacer(list) {
  const cell = 0.25,
    cells = new Map(),
    key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
  const add = (tree) => {
    const k = key(tree[0], tree[1]);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(tree);
  };
  list.forEach(add);
  return {
    add,
    room(x, z, r, share) {
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const [a, b, c] of cells.get(key(x + i * cell, z + j * cell)) ?? [])
            if ((x - a) * (x - a) + (z - b) * (z - b) < ((r + c) * share) ** 2) return false;
      return true;
    },
  };
}

// --- Low plants ------------------------------------------------------------------------------

const colors = (...list) => list.map((c) => new T.Color(c));
const paint = {
  shrub: colors("#47783a", "#5f8a3c", "#33663c", "#75913f", "#3f6f4a", "#54803a"),
  grass: colors("#6f8f45", "#849a46", "#a3a052", "#587f3d"),
  flower: colors("#f2c04a", "#ee9fb4", "#f7f1e2", "#a58ad0", "#e58a6a"),
};
const tone = new T.Color();
const shade = (color, k) =>
  tone.setRGB(Math.min(1, color.r * k), Math.min(1, color.g * k), Math.min(1, color.b * k));
const SOLID = -1; // code of the `facade` attribute, see region.js
/** No roof reaches so many metres to one side, so this tells the petals, which are gone in winter. See PETALS in region.js. */
export const PETAL = -1000;
/** Most vertices of one tuft of flowers. */
const COST = 21;
const METRES = 150; // in a unit
/** Stands for tuft() and flowers() where a shrub is to be an instance. */
const SHRUB = "shrub";
/** Plants whose place somebody else has chosen: along a bed, on the slope down to a stream, and beside a railway. */
const RIM = "rim",
  REED = "reed",
  VERGE = "verge";

/** Three arching blades, seen from both sides. */
function tuft(batch, x, y, z, r, color, rand) {
  const turn = rand() * TAU;
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a), w = r * 0.24,
      put = (out, side, h, light) =>
        batch.push(x + c * out - s * side, y + h, z + s * out + c * side, c * 0.4, 0.917, s * 0.4, shade(color, light), 0, 0, SOLID),
      p = put(r * 0.12, -w, 0, 0.55),
      q = put(r * 0.12, w, 0, 0.55),
      tip = put(r * (0.6 + rand() * 0.4), 0, r * (1.2 + rand() * 0.6), 1.25);
    batch.index.push(p, q, tip, p, tip, q);
  }
}

/** A tuft that carries one to three open flowers. */
function flowers(batch, x, y, z, r, color, rand, compact) {
  tuft(batch, x, y, z, r * 0.85, paint.grass[3], rand);
  const turn = rand() * TAU;
  for (let i = 0; i < (compact ? 1 : 3); i++) {
    const a = turn + i * 2.4, out = compact ? 0 : r * 0.5, size = r * (compact ? 0.5 : 0.34),
      u = x + Math.cos(a) * out, v = z + Math.sin(a) * out, h = y + r * (1.25 + rand() * 0.45),
      ring = [0, 1, 2, 3].map((k) =>
        batch.push(u + Math.cos(a + (k * TAU) / 4) * size, h + (k % 2) * size * 0.3, v + Math.sin(a + (k * TAU) / 4) * size,
          0, 1, 0, shade(color, k % 2 ? 1.1 : 0.85), PETAL, 0, SOLID));
    batch.index.push(ring[0], ring[2], ring[1], ring[0], ring[3], ring[2]);
  }
}

// --- Placement -------------------------------------------------------------------------------

/**
 * `cover(x, z)` is the planting mask of region.js: [woodland, lawn, wild land]. Chunks are
 * { x, z, seed, roads }, `size` their [width, depth]. `blocked(x, z, r)` adds what only
 * region.js knows: decks, models, plots, stops and forecourts. `kept(x, z, r)` is ground with a
 * use of its own, see yard-cover.js, which belts and thickets leave alone. With `meadows` the
 * open grass is kept short, as around an old European town, instead of growing over. `schools(x, z)` tells of a Korean town
 * where the ground of a school is, and then that and the parks are tended. `treeless(x, z, low)` tells in the Alps where it is
 * too high or too steep, see crags.js.
 */
export function createGreens({ map, cover, ground, unit, size: [CW, CD], compact, kept = () => false, meadows = false, schools = null, treeless = null }) {
  const free = createGuard(map, unit),
    budget = greenBudget(compact);
  const slope = (x, z, r) => {
    const h = [ground(x - r, z), ground(x + r, z), ground(x, z - r), ground(x, z + r)];
    return { low: Math.min(...h), steep: (Math.max(...h) - Math.min(...h)) / (2 * r) };
  };
  /** An even sequence over the chunk: whatever cap ends it, no side is left bare. */
  const spot = (chunk, n, salt) => [
    chunk.x + CW * part(hash(chunk.seed, salt) + n * 0.7548776662466927),
    chunk.z + CD * part(hash(salt, chunk.seed) + n * 0.5698402909980532),
  ];

  /** Second rows and gaps along the streets, in an order that favors no street. */
  function verge(chunk) {
    const list = [];
    for (const { p, w, kind, bridge } of chunk.roads) {
      const step = streets[kind];
      if (bridge || !step) continue;
      const stand = hash(...p[0]); // one species from end to end, as in avenue()
      let next = step / 2; // goes on over the bends
      for (let i = 1; i < p.length; i++) {
        const [x, z] = p[i - 1], dx = p[i][0] - x, dz = p[i][1] - z, l = Math.hypot(dx, dz);
        let d = next;
        for (; d < l; d += step)
          for (const side of [-1, 1])
            for (const metres of kind === "minor" ? [7] : [7.5, 14]) {
              const o = (side * (w / 2 + metres)) / unit,
                u = x + (dx * d - dz * o) / l,
                v = z + (dz * d + dx * o) / l;
              if (u < chunk.x || u >= chunk.x + CW || v < chunk.z || v >= chunk.z + CD) continue;
              if (hash(v, u) < 0.3 + 0.6 * drift(u, v)) list.push([u, v, stand, hash(u, v)]);
            }
        next = d - l;
      }
    }
    return list.sort((a, b) => a[3] - b[3]);
  }
  /** Trees in thickets of some hundred metres beside motorways and their slip roads. */
  function roadsides(chunk) {
    const list = [];
    for (const { p, w, kind, bridge, sunk } of chunk.roads) {
      if (kind !== "motorway" || bridge || sunk) continue;
      let next = thickets.step / 2;
      for (let i = 1; i < p.length; i++) {
        const [x, z] = p[i - 1], dx = p[i][0] - x, dz = p[i][1] - z, l = Math.hypot(dx, dz);
        let d = next;
        for (; d < l; d += thickets.step)
          for (const side of [-1, 1])
            thickets.rows.forEach((metres, row) => {
              const own = hash(x + dx * d, z + dz * d + side * metres),
                o = (side * (w / 2 + metres + own * 3)) / unit,
                u = x + (dx * d - dz * o) / l,
                v = z + (dz * d + dx * o) / l;
              if (u < chunk.x || u >= chunk.x + CW || v < chunk.z || v >= chunk.z + CD) return;
              // Thickets are deep in their middle and end in a single row.
              if (thicket(u, v) * 1.4 < 0.12 + row * 0.3 + own * 0.3 || kept(u, v, TRUNK / unit)) return;
              // No trees along fields, as along streets.
              const r = 0.022 + own * 0.02;
              if (free(u, v, r, false, true)) list.push([u, v, r, hash(v, u)]);
            });
        next = d - l;
      }
    }
    return list.sort((a, b) => a[3] - b[3]);
  }

  /**
   * Places on both sides of the footpaths through lawns and parks, in an order that favors no
   * path. Each side of a path is planted in stretches.
   */
  function walks(chunk, yard) {
    const list = [],
      step = 8 / unit;
    for (const { p, w, kind, bridge } of chunk.roads) {
      if (bridge || kind !== "path") continue;
      let next = step / 2,
        n = 0;
      for (let i = 1; i < p.length; i++) {
        const [x, z] = p[i - 1], dx = p[i][0] - x, dz = p[i][1] - z, l = Math.hypot(dx, dz);
        let d = next;
        for (; d < l; d += step, n++)
          for (const side of [-1, 1]) {
            // Every crown ends beside the path.
            const r = 0.016 + 0.011 * hash(p[0][0] + n, p[0][1] - side),
              out = r + (w / 2 + CLEAR.path + 0.2) / unit,
              u = x + (dx * d - side * dz * out) / l,
              v = z + (dz * d + side * dx * out) / l;
            if (u < chunk.x || u >= chunk.x + CW || v < chunk.z || v >= chunk.z + CD) continue;
            if (hash(p[0][0] + Math.floor(n / 7), p[0][1] + side) > 0.62) continue;
            if (yard(u, v) !== LAWN && cover(u, v)[1] < 0.5) continue;
            list.push([u, v, r, hash(u, v)]);
          }
        next = d - l;
      }
    }
    return list.sort((a, b) => a[3] - b[3]);
  }

  /**
   * Places along the borders of fenced land, in an order that favors no side. Each border is
   * planted in stretches with a kind of tree of their own.
   */
  const sites = map.areas.filter((area) => fenced.has(area.kind) && !map.railways?.has(area));
  function belts(chunk) {
    const list = [],
      step = 9 / unit;
    for (const { rings, box } of sites) {
      if (box[0] > chunk.x + CW || box[1] < chunk.x || box[2] > chunk.z + CD || box[3] < chunk.z) continue;
      for (const ring of rings) {
        let next = step / 2,
          n = 0;
        for (let i = 0; i < ring.length; i++) {
          const [x, z] = ring[i], [a, b] = ring[(i + 1) % ring.length],
            dx = a - x, dz = b - z, l = Math.hypot(dx, dz);
          let d = next;
          // The map cuts its areas along both axes, where there is no border.
          const cut = Math.abs(dx) < 1e-4 || Math.abs(dz) < 1e-4;
          for (; d < l; d += step, n++) {
            const part = Math.floor(n / 9), stand = hash(ring[0][0] + part, ring[0][1]);
            if (cut || stand > 0.72) continue;
            const r = 0.02 + 0.012 * hash(x + n, z);
            for (const side of [-1, 1]) {
              const out = side * (r + 1.5 / unit),
                u = x + (dx * d - dz * out) / l,
                v = z + (dz * d + dx * out) / l;
              if (u < chunk.x || u >= chunk.x + CW || v < chunk.z || v >= chunk.z + CD) continue;
              if (inside(rings, u, v) && !kept(u, v, TRUNK / unit)) list.push([u, v, r, part, hash(u, v)]);
            }
          }
          next = d - l;
        }
      }
    }
    return list.sort((a, b) => a[4] - b[4]);
  }
  /** Whether the grass is kept short there. */
  const grazed = (w, g) => meadows && w < 0.1 && g > MEADOW.from && g < MEADOW.to;
  /** How the ground is tended there, or null. */
  const tendedAt = (x, z, w, g) => (!schools || w > 0.1 ? null : g > TENDED.from ? TENDED.park : schools(x, z) ? TENDED.school : null);
  /** From 0 to 1, how overgrown wild land is: thickets of some 60 m, apart by meadows. */
  const thicket = (x, z) => smoothstep(drift(x * 1.7 + 5, z * 1.6 - 3), 0.62, 0.82);

  /**
   * Trees to add to `list`, whose items are [x, z, radius, tint, stand]. `yard(x, z)` tells the
   * ground between buildings, see yard-cover.js.
   */
  function trees(chunk, list, blocked, far = false, yard = null) {
    const most = far ? budget.far : budget.near,
      gaps = spacer(list),
      rand = random(chunk.seed * 31 + (far ? 5 : 11)),
      added = [];
    function plant(x, z, r, share, stand, sunk = 0) {
      // Neighbours in a grove lean to one tone, each with a share of its own.
      const own = rand(), street = stand !== undefined,
        tint = street ? own : 0.6 * drift(z, x) + 0.4 * own;
      if (!gaps.room(x, z, r, share) || !free(x, z, r, false, street)) return false;
      if (treeless?.(x, z) || slope(x, z, 0.05).steep > STEEP.tree || blocked(x, z, r)) return false;
      const tree = street ? [x, z, r, tint, stand] : [x, z, r, tint];
      if (sunk) tree[5] = ground(x, z) - r * sunk;
      gaps.add(tree);
      added.push(tree);
      return true;
    }
    if (!far)
      for (const [x, z, stand, own] of verge(chunk)) {
        if (added.length >= most * VERGES) break;
        plant(x, z, 0.024 + own * 0.014, 0.95, stand);
      }
    if (!far)
      for (const [x, z, r] of roadsides(chunk)) {
        if (added.length >= most * ROADSIDES) break;
        plant(x, z, r, 0.75);
      }
    if (yard)
      for (const [x, z, r] of walks(chunk, yard)) {
        if (added.length >= most * WALKS) break;
        plant(x, z, r, 0.8);
      }
    if (!far)
      for (const [x, z, r] of belts(chunk)) {
        if (added.length >= most * BELTS) break;
        plant(x, z, r, 0.85);
      }
    // Small trees in loose groups on the lawns of yards, and a few on their paving.
    if (yard) {
      const cap = Math.min(most, added.length + most * YARDS);
      for (let n = 0; n < CW * CD * (compact ? 60 : 260) && added.length < cap; n++) {
        const [x, z] = spot(chunk, n, 21),
          ground = yard(x, z),
          chance = rand(), size = rand();
        if (ground !== LAWN && ground !== PAVED) continue;
        const rate = (ground === LAWN ? 0.62 : 0.15) * (0.35 + 1.3 * smoothstep(drift(z, x), 0.3, 0.7)) * (tendedAt(x, z, 0, 0)?.trees ?? 1);
        if (chance < rate) plant(x, z, 0.017 + size * size * 0.018, 0.85);
      }
    }
    // From afar woods fill at most half of the rest, so that parks and estates get their share.
    // Close up their crowns meet over a floor of their own.
    let woods = far ? Math.floor((most - added.length) / 2) : budget.woods,
      others = most - added.length;
    const tries = Math.round(CW * CD * (far ? 9 : compact ? 90 : 190)),
      full = compact ? 1.5 : 1; // fewer but larger crowns fill the woods of a phone
    for (let n = 0; n < tries * WOODS.rounds && (woods > 0 || (others > 0 && n < tries)); n++) {
      const [x, z] = spot(chunk, n, far ? 3 : 1),
        [w, g] = cover(x, z),
        closer = n >= tries; // for the woods alone
      if (closer && w <= 0.6) continue;
      const chance = rand(), size = rand();
      if (w > 0.6) {
        if (woods <= 0 || (far && others <= 0)) continue;
        if (!plant(x, z, far ? 0.12 + size * 0.08 : (0.038 + size * size * 0.046) * full, (far ? 0.6 : 0.5) * (closer ? WOODS.closer : 1), undefined, far ? 0 : SUNK)) continue;
        woods--;
        if (far) others--;
      } else if (w < 0.1 && g > 0.1 && others > 0) {
        // Parks most, then lawns, then the greens between houses, always in loose groups.
        const rate = (0.22 + 0.55 * g) * (0.15 + 1.6 * smoothstep(drift(x, z), 0.32, 0.68)) * (grazed(w, g) ? MEADOW.trees : tendedAt(x, z, w, g)?.trees ?? 1);
        if (chance < rate && plant(x, z, far ? 0.055 + size * 0.045 : 0.027 + size * 0.028, 0.8)) others--;
      }
    }
    // Thickets and young trees before the tree line of a wood, where no yard has been painted.
    if (!far) {
      const end = added.length + budget.wild;
      for (let n = 0; n < tries * FRINGE.tries && added.length < end; n++) {
        const [x, z] = spot(chunk, n, 33), chance = rand(), size = rand();
        if (!(cover(x, z)[2] > 0.9) || (yard && yard(x, z) !== NONE)) continue;
        if (chance < FRINGE.trees + 0.8 * thicket(x, z) && !kept(x, z, TRUNK / unit)) plant(x, z, 0.022 + size * size * 0.034, 0.66);
      }
    }
    return added;
  }

  /**
   * Clusters of low plants, those of `banks`, the `weeds` of open country, those of the `verge` of a railway and rows of shrubs along
   * the rims of `beds`, see yard-beds.js. Grass and flowers are added to `batch`. Returns { vertices, plants, shrubs },
   * the last for thicket() of mini-bush.js.
   */
  function low(batch, chunk, list, blocked, yard = null, banks = [], beds = [], weeds = [], verge = []) {
    const count = () => batch.position ? batch.position.length / 3 : batch.vertices.length,
      start = count(),
      rand = random(chunk.seed * 53 + 17),
      trunks = spacer(list.map(([x, z]) => [x, z, 0.006])),
      plants = [],
      shrubs = [],
      full = () => shrubs.length >= budget.shrubs && count() - start + COST > budget.vertices;
    // A bed was laid out clear of the streets, and reeds stand in the wet: neither needs `free` ground,
    // but they may meet a pitch.
    function plant(draw, x, z, r, color, own = null) {
      if (x < chunk.x || x >= chunk.x + CW || z < chunk.z || z >= chunk.z + CD) return;
      if (draw === SHRUB ? shrubs.length >= budget.shrubs : count() - start + COST > budget.vertices) return;
      if (own !== VERGE && yard?.(x, z) === PAVED) return; // a cluster may lean over flagstones, but nothing roots in them
      if (!trunks.room(x, z, r, 0.9) || (own ? free.barren(x, z, r) : !free(x, z, r, true)) || blocked(x, z, r)) return;
      const { low: y, steep } = slope(x, z, r);
      if (steep > (own === REED ? STEEP.reed : STEEP.bush) || treeless?.(x, z, true)) return;
      if (draw === SHRUB) shrubs.push([x, y - r * 0.05, z, r, color, rand() * TAU, 0.85 + rand() * 0.4]);
      else draw(batch, x, y - r * 0.05, z, r, color, rand, compact);
      plants.push([x, z, r]);
    }
    const pick = (colors) => colors[Math.floor(rand() * colors.length)];
    // First those for which riverbanks.js and land-detail.js have painted the ground.
    const wet = start + budget.vertices * BANKS,
      bush = (x, z, r) => plant(SHRUB, x, z, r * 0.85, paint.shrub[Math.floor(hash(x, z) * paint.shrub.length)]);
    for (const [x, z, r, tone] of banks) {
      if (tone ? count() > wet : shrubs.length > budget.shrubs * BANKS) continue;
      const size = Math.min(r, 0.013);
      if (!tone) bush(x, z, size);
      else
        for (let i = 0; i < (compact ? 1 : 3); i++) {
          const a = i * 2.4 + x * 90, d = i ? size * 0.7 : 0;
          plant(tuft, x + Math.cos(a) * d, z + Math.sin(a) * d, Math.max(size, 0.009) * 0.75, paint.grass[(tone + i) % 4], REED);
        }
    }
    // Their ground was yard before rail-verge.js took it.
    for (const [x, z, r, tone] of verge) {
      if (tone === undefined) {
        if (shrubs.length < budget.shrubs * RAILSIDE) plant(SHRUB, x, z, r, paint.shrub[Math.floor(hash(x, z) * paint.shrub.length)], VERGE);
      } else if (count() < wet) plant(tuft, x, z, r, paint.grass[tone % 4], VERGE);
    }
    const wild = shrubs.length + budget.shrubs * WEEDS;
    for (const [x, z, r] of weeds) if (shrubs.length < wild) bush(x, z, r);
    if (yard) hedges(beds, budget.shrubs * RIMS);
    /**
     * Low hedges along parts of the rims, each of one color, and a shrub here and there. The
     * more rim there is, the fewer parts are planted, so that no side is left bare.
     */
    function hedges(beds, most) {
      const step = 1.5 / METRES,
        inset = 1.25 / METRES,
        stretch = 7; // shrubs
      let spots = 0;
      const rows = beds.map((ring) => {
        let long = 0;
        for (let i = 0; i < ring.length; i += 2) {
          const j = (i + 2) % ring.length;
          long += Math.hypot(ring[j] - ring[i], ring[j + 1] - ring[i + 1]);
        }
        spots += long / step;
        return long;
      });
      const room = most - shrubs.length,
        share = Math.min(0.42, (0.9 * room) / Math.max(1, spots));
      beds.forEach((ring, n) => {
        if (rows[n] < 6 * step) return;
        let left = step / 2,
          k = 0;
        for (let i = 0; i < ring.length; i += 2) {
          const j = (i + 2) % ring.length,
            dx = ring[j] - ring[i],
            dz = ring[j + 1] - ring[i + 1],
            l = Math.hypot(dx, dz);
          for (; left < l; left += step, k++) {
            const part = Math.floor(k / stretch),
              own = hash(ring[0] + part * 0.37, ring[1]),
              row = own < share * 0.85;
            if (!row && hash(ring[1] + k, ring[0]) > share * 0.15) continue;
            const x = ring[i] + (dx * left) / l,
              z = ring[i + 1] + (dz * left) / l;
            // All rings have their lawn on the left. What is green on the right belongs to the bed across the way.
            const u = x + (dz * inset) / l,
              v = z - (dx * inset) / l;
            if (yard(u, v) === LAWN) {
              const r = (row ? 0.0062 : 0.0075) + 0.0022 * hash(u, v);
              plant(SHRUB, u, v, r, paint.shrub[Math.floor(hash(own, part) * paint.shrub.length)], RIM);
            }
          }
          left -= l;
        }
      });
    }
    const tries = compact ? 900 : 3600;
    for (let n = 0; n < tries && !full(); n++) {
      const [x, z] = spot(chunk, n, 9),
        [w, g, o] = cover(x, z), chance = rand(), lawn = yard?.(x, z) === LAWN ? 0.4 : 0,
        wild = o > 0.9 && !(yard && yard(x, z) !== NONE) && !kept(x, z, TRUNK / unit) ? FRINGE.shrubs + 0.3 * thicket(x, z) : 0;
      // Between houses only where a lawn shows: shrubs out of bare ground look lost.
      const mown = meadows && lawn > 0 && w < 0.1,
        short = !mown && grazed(w, g),
        tended = tendedAt(x, z, w, g),
        bushy = tended ? chance < tended.bush + tended.thicket * thicket(x, z) : mown ? chance < MEADOW.garden : !short || chance < MEADOW.bush + MEADOW.thicket * thicket(x, z);
      if (w > 0.6 ? chance > 0.15 : chance > (tended ? Math.max(tended.tufts, tended.thicket * thicket(x, z)) : short || mown ? MEADOW.tufts : Math.max(lawn, wild, g > GREEN ? 0.3 + 0.6 * g : 0))) continue;
      if (!free(x, z, 0.012, true) || blocked(x, z, 0.012)) continue;
      // One kind leads, a second one mixes in, and flowers keep to a single color.
      // The leading shrub and the grass hold over a whole grove.
      const kin = (colors) => colors[Math.min(colors.length - 1, Math.floor((0.8 * drift(z, x) + 0.2 * rand()) * colors.length))];
      const lead = kin(paint.shrub), other = pick(paint.shrub), grass = kin(paint.grass), petal = pick(paint.flower),
        inBed = lawn > 0, // where all of a cluster has to stay, and is kept low
        // A cluster ends where the lawn, the park or the wood does. Both are known by pixels of 2.5 m, so it is asked for on all sides.
        within = (u, v) => [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([s, t]) => {
          const at = [u + (s * EDGE) / unit, v + (t * EDGE) / unit];
          if (inBed) return yard(...at) === LAWN;
          const [a, b, c] = cover(...at);
          return a > 0.6 || b > GREEN || c > 0.9;
        }),
        first = (inBed ? 0.0075 : 0.011) + rand() * (inBed ? 0.003 : 0.006), shrubs = compact ? 2 : 2 + Math.floor(rand() * 3), turn = rand() * TAU;
      if (!within(x, z)) continue;
      if (bushy) plant(SHRUB, x, z, first, lead);
      for (let i = 1; bushy && i < shrubs; i++) {
        const r = first * lerp(0.55, 0.85, rand()), a = turn + i * 2.4, d = (first + r) * 0.86;
        const [u, v] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        if (within(u, v)) plant(SHRUB, u, v, r, i % 2 ? other : lead);
      }
      const small = compact ? 3 : 7;
      for (let i = 0; i < small; i++) {
        const a = turn + 1 + i * 2.4, d = first * lerp(1.5, 2.9, rand()), r = 0.0045 + rand() * 0.003,
          bloom = i % 3 === 1;
        const [u, v] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        if (within(u, v)) plant(bloom ? flowers : tuft, u, v, r, bloom ? petal : grass);
      }
    }
    return { vertices: count() - start, plants, shrubs };
  }
  return { trees, low, junction: free.junction, barren: free.barren };
}
