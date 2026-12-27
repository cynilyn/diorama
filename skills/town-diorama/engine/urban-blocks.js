// The ground that is left between mapped buildings and streets in built-up places, cut into
// plots that run parallel to their street. Nothing here is mapped: a plot only says that
// town ground is likely, never what stands there. A grid finds the gaps, and every plot is
// then checked against the mapped outlines. Lengths are in metres, points in map units.

import { boxOf, closer, createIndex, gap, inside } from "./block-paving.js";
import { pavementOf } from "./road-metres.js";

const CELL = 5; // the grid
const TOWN = 60; // cells in which buildings are counted, 3 x 3 at a time
const STREET = 75; // farthest street that a plot may belong to
const STEEP = 0.12; // as in lot-surface.js
const NARROW = 9, SHORT = 12; // smallest plot
const BLOCKED = 1, ZONED = 2;
/** A backstop for phones. A map that reaches it lacks its narrowest plots. */
export const LIMIT = 26000;

/** Free ground beside each kind of line, beyond half its width. */
const verge = { path: 1.5, service: 2.5, rail: 8, runway: 20, motorway: 8 };
const BEHIND = 2; // the pavement of a street
export const clearance = ({ kind, w }) => w / 2 + (verge[kind] ?? pavementOf({ kind }) + BEHIND);
export const WALL = 2.5; // to any building
export const EDGE = 2; // to green, water and landmarks
const BESIDE = 1; // to the next plot

const barred = new Set(["path", "rail", "runway", "motorway", "trunk"]);
const kept = new Set([
  "wood", "park", "grass", "golf", "cemetery", "playground", "pitch", "sand", "water", "military",
  "school", // whose grounds are those of works-yard.js
]);
// The first that holds a place decides on its use.
const zoneKinds = ["hospital", "commercial", "industrial", "residential"];
/** Largest plots, along the street and away from it. */
const sizes = {
  residential: [34, 24], commercial: [38, 28], industrial: [62, 42],
  office: [44, 32], mixed: [34, 24],
};

function hash(x, z) {
  let n = Math.imul(Math.round(x * 200), 374761393) + Math.imul(Math.round(z * 200), 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}
const apart = (a, b) => a[0] > b[1] || a[1] < b[0] || a[2] > b[3] || a[3] < b[2];
const edges = (p, visit) => p.forEach((a, i) => visit(a, p[(i + 1) % p.length]));

/**
 * Plan the plots of a whole map as `{ p, box, kind, source, seed }`, `p` being a rectangle
 * with its longest side first. `ground(x, z)` is the height in map units, `sites` are the
 * boxes of modelled landmarks. Leaves the map as it is.
 */
export function planUrbanBlocks(
  { areas = [], roads = [], streams = [], buildings = [] },
  { unit, sites = [], ground = () => 0 },
) {
  if (!buildings.length) return [];
  let X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
  for (const { p } of buildings)
    for (const [x, z] of p) {
      X0 = Math.min(X0, x);
      X1 = Math.max(X1, x);
      Z0 = Math.min(Z0, z);
      Z1 = Math.max(Z1, z);
    }
  const cell = CELL / unit,
    cols = Math.ceil((X1 - X0) / cell),
    rows = Math.ceil((Z1 - Z0) / cell),
    grid = new Uint8Array(cols * rows);
  const col = (x) => Math.floor((x - X0) / cell),
    row = (z) => Math.floor((z - Z0) / cell);

  function fill(rings, visit) {
    const lines = new Map(); // where the outline cuts the middle of each row
    for (const ring of rings)
      edges(ring, ([a, b], [c, d]) => {
        const last = Math.min(rows - 1, row(Math.max(b, d)));
        for (let j = Math.max(0, row(Math.min(b, d))); j <= last; j++) {
          const z = Z0 + (j + 0.5) * cell;
          if (b > z === d > z) continue;
          if (!lines.has(j)) lines.set(j, []);
          lines.get(j).push(a + ((c - a) * (z - b)) / (d - b));
        }
      });
    for (const [j, cuts] of lines) {
      cuts.sort((a, b) => a - b);
      for (let k = 1; k < cuts.length; k += 2) {
        const end = Math.min(cols - 1, Math.floor((cuts[k] - X0) / cell - 0.5));
        for (let i = Math.max(0, Math.ceil((cuts[k - 1] - X0) / cell - 0.5)); i <= end; i++)
          visit(j * cols + i);
      }
    }
  }
  const block = (n) => (grid[n] |= BLOCKED);
  /** Block all cells whose centre lies within `r` map units of ab, in short pieces. */
  function stroke(a, b, r) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (12 * cell)));
    const ll = dx * dx + dz * dz || 1;
    for (let k = 0; k < parts; k++) {
      const xa = a[0] + (dx * k) / parts, xb = a[0] + (dx * (k + 1)) / parts,
        za = a[1] + (dz * k) / parts, zb = a[1] + (dz * (k + 1)) / parts;
      const i1 = Math.min(cols - 1, col(Math.max(xa, xb) + r)),
        j1 = Math.min(rows - 1, row(Math.max(za, zb) + r));
      for (let j = Math.max(0, row(Math.min(za, zb) - r)); j <= j1; j++)
        for (let i = Math.max(0, col(Math.min(xa, xb) - r)); i <= i1; i++) {
          const x = X0 + (i + 0.5) * cell - a[0], z = Z0 + (j + 0.5) * cell - a[1];
          const t = Math.max(0, Math.min(1, (x * dx + z * dz) / ll));
          if ((x - dx * t) ** 2 + (z - dz * t) ** 2 < r * r) block(j * cols + i);
        }
    }
  }

  // What is mapped, on the grid and as outlines. Fields give way to towns, see planLots().
  const lines = createIndex(), solids = createIndex(), zones = createIndex(), streets = createIndex();
  function line(a, b, metres, field) {
    const r = metres / unit,
      box = boxOf([a, b], r);
    if (!field) stroke(a, b, r);
    lines.add(box, { a, b, r, box, field });
  }
  function solid(rings, metres, field = false) {
    solids.add(boxOf(rings[0]), { rings, field });
    fill(rings, field ? (n) => grid[n] & ZONED || block(n) : block);
    for (const ring of rings) edges(ring, (a, b) => line(a, b, metres, field));
  }
  for (const area of areas)
    if (zoneKinds.includes(area.kind)) {
      zones.add(boxOf(area.rings[0]), area);
      fill(area.rings, (n) => (grid[n] |= ZONED));
    }
  for (const { kind, rings } of areas)
    if (kept.has(kind) || kind === "farmland") solid(rings, EDGE, kind === "farmland");
  for (const [a, b, c, d] of sites) solid([[[a, c], [b, c], [b, d], [a, d]]], EDGE);
  for (const { p } of buildings) solid([p], WALL);
  for (const { p, w } of streams) for (let i = 1; i < p.length; i++) line(p[i - 1], p[i], w / 2 + 4);
  for (const road of roads)
    for (let i = 1; i < road.p.length; i++) {
      const [a, b] = [road.p[i - 1], road.p[i]];
      line(a, b, clearance(road));
      if (!barred.has(road.kind) && !road.bridge && (a[0] !== b[0] || a[1] !== b[1]))
        streets.add(boxOf([a, b]), { a, b });
    }

  // Buildings nearby, by use.
  const per = TOWN / CELL,
    wide = Math.ceil(cols / per) + 2,
    towns = Array.from({ length: wide * (Math.ceil(rows / per) + 2) }, () => null);
  const town = (i, j) => (Math.floor(j / per) + 1) * wide + Math.floor(i / per) + 1;
  for (const { p, h, type } of buildings) {
    const [a, b, c, d] = boxOf(p),
      n = town(col((a + b) / 2), row((c + d) / 2));
    const use = type === 1 || (!type && h < 9) ? "home" : { 2: "shop", 3: "works" }[type] ?? "mixed";
    for (const dj of [-wide, 0, wide])
      for (const di of [-1, 0, 1]) {
        const t = (towns[n + dj + di] ??= { all: 0, home: 0, mixed: 0, shop: 0, works: 0, tall: 0 });
        t.all++;
        t[use]++;
        if (use === "shop" && h >= 30) t.tall++;
      }
  }
  for (let j = 0, n = 0; j < rows; j++)
    for (let i = 0; i < cols; i++, n++)
      if (!(grid[n] & BLOCKED) && !(towns[town(i, j)]?.all >= (grid[n] & ZONED ? 2 : 6))) block(n);

  // Cells to the nearest blocked one, counted like a king's moves. The rim stays 0.
  const depth = new Uint8Array(cols * rows),
    DEEPEST = 5;
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1, n = j * cols + 1; i < cols - 1; i++, n++)
      if (!(grid[n] & BLOCKED))
        depth[n] = 1 + Math.min(
          DEEPEST - 1, depth[n - 1], depth[n - cols - 1], depth[n - cols], depth[n - cols + 1],
        );
  for (let j = rows - 2; j > 0; j--)
    for (let i = cols - 2, n = j * cols + i; i > 0; i--, n--)
      if (depth[n])
        depth[n] = Math.min(
          depth[n],
          1 + Math.min(depth[n + 1], depth[n + cols - 1], depth[n + cols], depth[n + cols + 1]),
        );

  const zoneAt = (q) => {
    const found = [...zones.near([q[0], q[0], q[1], q[1]])].filter((a) => inside(a.rings, q));
    return zoneKinds.find((kind) => found.some((a) => a.kind === kind));
  };
  function useOf(q, t) {
    const zone = zoneAt(q);
    if (zone === "hospital") return "mixed";
    if (zone === "commercial") return t.tall * 2 > t.all ? "office" : zone;
    if (zone) return zone;
    if (t.home * 2 > t.all) return "residential";
    if (t.works * 2 > t.all) return "industrial";
    return t.shop * 2 > t.all ? "commercial" : "mixed";
  }
  // One direction for each patch of 30 m, so that neighbours stand in line.
  const directions = new Map();
  function direction(i, j) {
    const u = Math.floor(i / 6), v = Math.floor(j / 6), key = v * cols + u;
    if (directions.has(key)) return directions.get(key);
    const q = [X0 + (u * 6 + 3) * cell, Z0 + (v * 6 + 3) * cell];
    let best = STREET / unit, found = null;
    for (const { a, b } of streets.near(boxOf([q], best))) {
      const d = gap(q, q, a, b);
      if (d >= best) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      best = d;
      found = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    }
    directions.set(key, found);
    return found;
  }
  const open = ([x, z]) => {
    const i = col(x), j = row(z);
    return i >= 0 && j >= 0 && i < cols && j < rows && !(grid[j * cols + i] & BLOCKED);
  };
  const steep = (a, b) =>
    Math.abs(ground(...a) - ground(...b)) > STEEP * Math.hypot(a[0] - b[0], a[1] - b[1]);

  /** The check against the outlines themselves. */
  function clear(p) {
    const box = boxOf(p);
    if (box[0] < X0 || box[1] > X1 || box[2] < Z0 || box[3] > Z1) return false;
    if (steep(p[0], p[2]) || steep(p[1], p[3])) return false;
    for (let i = 0; i < 4; i++) if (steep(p[i], p[(i + 1) % 4])) return false;
    let field = false;
    for (const s of solids.near(box))
      if (!(field && s.field) && inside(s.rings, p[0])) {
        if (!s.field) return false;
        field = true;
      }
    for (const { a, b, r, box: other, field: f } of lines.near(box)) {
      if ((f && field) || apart(box, other)) continue;
      if (!inside([p], a) && !p.some((q, i) => closer(q, p[(i + 1) % 4], a, b, r))) continue;
      if (!f) return false;
      field = true;
    }
    return !field || p.every((q, i) => {
      const o = p[(i + 1) % 4];
      return zoneAt(q) && zoneAt([(q[0] + o[0]) / 2, (q[1] + o[1]) / 2]);
    });
  }

  const blocks = [];
  function grow(i, j) {
    const d = direction(i, j);
    if (!d) return;
    const q = [X0 + (i + 0.5) * cell, Z0 + (j + 0.5) * cell],
      [ux, uz] = d;
    const at = (s, o) => [q[0] + (ux * s - uz * o) / unit, q[1] + (uz * s + ux * o) / unit];
    if (steep(at(-9, 0), at(9, 0)) || steep(at(0, -9), at(0, 9))) return;
    const kind = useOf(q, towns[town(i, j)]),
      vary = 0.8 + (hash(...q) % 1000) / 2500;
    const [long, deep] = sizes[kind].map((n) => n * vary);
    // Along the street, then away from it, on either side in turn.
    const reach = [0, 0, 0, 0]; // left, right, back, front
    const going = [true, true, true, true];
    while (going.some(Boolean))
      for (let k = 0; k < 4; k++) {
        if (!going[k]) continue;
        const across = k < 2 ? 2 : 0,
          to = reach[k] + 2.5;
        going[k] = to + reach[k ^ 1] <= (k < 2 ? long : deep);
        const from = -reach[across],
          span = reach[across + 1] - from,
          n = Math.ceil(span / 4) || 1;
        for (let s = 0; s <= n && going[k]; s++) {
          const m = from + (span * s) / n,
            o = k % 2 ? to : -to;
          going[k] = open(k < 2 ? at(o, m) : at(m, o));
        }
        if (going[k]) reach[k] = to;
      }
    // The grid is coarse, so that a plot may have to draw back a little.
    for (const inset of [0, 1.5, 3]) {
      const [l, r, b, f] = reach.map((n) => n - inset);
      if (Math.min(l + r, b + f) < NARROW || Math.max(l + r, b + f) < SHORT) return;
      let p = [at(-l, -b), at(r, -b), at(r, f), at(-l, f)];
      if (b + f > l + r) p = [...p.slice(1), p[0]];
      if (!clear(p)) continue;
      const box = boxOf(p),
        x = (box[0] + box[1]) / 2,
        z = (box[2] + box[3]) / 2;
      blocks.push({ p, box, kind, source: "inferred", seed: hash(x, z) });
      solid([p], BESIDE);
      return;
    }
  }
  // The widest gaps first, else slivers would cut them up.
  for (let wanted = DEEPEST; wanted >= 2; wanted--)
    for (let j = 1, n = cols; j < rows - 1; j++)
      for (let i = 0; i < cols; i++, n++)
        if (depth[n] === wanted && (i + j) % 2 === 0 && !(grid[n] & BLOCKED)) {
          grow(i, j);
          if (blocks.length === LIMIT) return blocks;
        }
  return blocks;
}
