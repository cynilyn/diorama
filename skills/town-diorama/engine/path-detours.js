// Footpaths that cross a sports ground or a playground. In a plan both are easily drawn a few metres
// too close to each other. Nobody walks across a court, so the path runs around its nearer side.

import { indexBoxes } from "./box-index.js";
import { odd, sizeOf } from "./plan-geometry.js";

const ASIDE = 1.2; // metres between the edge of a ground and that of a path around it
const LEAST = 2; // metres on a ground that are only the rounding of the map
const DETOUR = 4; // times as long as the way across, at most
const WALL = 1.2; // metres from a building to the middle of a path
const STUB = 4; // metres; no path is left shorter than this
const grounds = new Set(["pitch", "playground"]);

const boxOf = (p) => {
  const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
};
const length = (p) => p.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - p[i][0], z - p[i][1]), 0);

/** An outline without points that repeat, moved outwards by `far`. */
function widen(ring, far) {
  const p = ring.filter(([x, z], i) => {
    const [a, b] = ring.at(i - 1);
    return Math.hypot(x - a, z - b) > 1e-6;
  });
  const turn = p.reduce((sum, [x, z], i) => sum + p.at(i - 1)[0] * z - x * p.at(i - 1)[1], 0) > 0 ? 1 : -1;
  const normals = p.map(([x, z], i) => {
    const [a, b] = p.at(i - 1),
      l = Math.hypot(x - a, z - b);
    return [(turn * (z - b)) / l, (-turn * (x - a)) / l]; // of the edge that ends here
  });
  return p.flatMap(([x, z], i) => {
    const [a, b] = normals[i],
      [c, d] = normals[(i + 1) % p.length],
      along = a * c + b * d;
    if (along < -0.3) return [[x + a * far, z + b * far], [x + c * far, z + d * far]];
    const k = far / (1 + along);
    return [[x + (a + c) * k, z + (b + d) * k]];
  });
}

/** Where a path meets an outline, along the path: [place on the path, place on the outline, x, z]. */
function meetings(p, ring) {
  const out = [];
  for (let i = 1; i < p.length; i++) {
    const [x, z] = p[i - 1],
      [dx, dz] = [p[i][0] - x, p[i][1] - z];
    ring.forEach(([a, b], j) => {
      const [c, d] = ring[(j + 1) % ring.length],
        cross = dx * (d - b) - dz * (c - a);
      if (!cross) return;
      const t = ((a - x) * (d - b) - (b - z) * (c - a)) / cross,
        s = ((a - x) * dz - (b - z) * dx) / cross;
      if (t >= 0 && t < 1 && s >= 0 && s < 1) out.push([i - 1 + t, j + s, x + t * dx, z + t * dz]);
    });
  }
  return out.sort((m, n) => m[0] - n[0]);
}
/** The part of a path between two places on it. */
function part(p, from, to) {
  const at = (t) => {
    const i = Math.min(p.length - 2, Math.floor(t)),
      k = t - i;
    return [p[i][0] + k * (p[i + 1][0] - p[i][0]), p[i][1] + k * (p[i + 1][1] - p[i][1])];
  };
  const out = [at(from)];
  for (let i = Math.floor(from) + 1; i < to; i++) out.push(p[i]);
  return [...out, at(to)];
}
/** The ways along an outline from one of its places to another, the shorter one first. */
function waysAround(ring, [, from, x, z], [, to, u, v]) {
  const n = ring.length,
    up = [[x, z]],
    down = [[x, z]];
  for (let i = Math.floor(from) + 1; i < to + (to < from ? n : 0); i++) up.push(ring[i % n]);
  for (let i = Math.floor(from); i > to - (to > from ? n : 0); i--) down.push(ring[(i + n) % n]);
  return [up, down].map((way) => [...way, [u, v]]).sort((a, b) => length(a) - length(b));
}

/** How much of a line lies inside an outline. */
function onGround(p, ring) {
  const stops = [0, ...meetings(p, ring).map(([t]) => t), p.length - 1];
  let sum = 0;
  for (let i = 1; i < stops.length; i++) {
    if (stops[i] - stops[i - 1] < 1e-9) continue;
    const half = part(p, stops[i - 1], (stops[i - 1] + stops[i]) / 2).at(-1);
    if (odd(ring, ...half)) sum += length(part(p, stops[i - 1], stops[i]));
  }
  return sum;
}
const toLine = ([x, z], [a, b], [c, d]) => {
  const [dx, dz] = [c - a, d - b],
    t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a - t * dx, z - b - t * dz);
};
const within = (q, p, far) => p.some((b, i) => i > 0 && toLine(q, p[i - 1], b) < far);

/** Whether a way beside `ground` keeps off all that a footpath cannot cross. */
function isClear(way, ground, { roads, areas, buildings, streams }, unit) {
  const box = boxOf(way),
    near = ({ box: [x0, x1, z0, z1] }) => x0 < box[1] && x1 > box[0] && z0 < box[3] && z1 > box[2];
  const spots = way.flatMap((q, i) => {
    if (!i) return [q];
    const p = way[i - 1],
      n = Math.ceil(length([p, q]) * unit);
    return Array.from({ length: n }, (_, k) => [0, 1].map((e) => p[e] + ((q[e] - p[e]) * (k + 1)) / n));
  });
  const free = (list, hits) => list.every((o) => !near(o) || !spots.some((q) => hits(o, q)));
  return (
    free(buildings, ({ p }, q) => odd(p, ...q) || within(q, [...p, p[0]], WALL / unit)) &&
    free(areas, ({ kind, rings }, q) =>
      (kind === "water" || grounds.has(kind)) && rings !== ground.rings &&
      rings.reduce((inside, ring) => inside !== odd(ring, ...q), false)) &&
    free(streams, ({ p, w }, q) => within(q, p, w / 2 / unit)) &&
    free(roads, ({ p, w, kind, bridge }, q) => kind !== "path" && !bridge && within(q, p, (w / 2 + 0.5) / unit))
  );
}

/**
 * Lead the footpaths of a `map` around its sports grounds and playgrounds. One that ends on a ground
 * ends beside it, and so do both parts of one that finds no way around. Returns the roads that are
 * left, in their order, with new parts at the end. `bounded(road, points)` renews the box of a path.
 */
export function leadAround(map, unit, bounded) {
  const list = map.areas
    .filter(({ kind }) => grounds.has(kind))
    .map(({ rings }) => ({ rings, box: boxOf(rings[0]), size: sizeOf(rings[0]), wide: new Map() }))
    // The largest first, as a way around a track is also one around the field inside.
    .sort((a, b) => b.size - a.size);
  const near = indexBoxes(list),
    gone = new Set(),
    added = [];

  /** What is left of the line of a path `w` metres wide, as lines. */
  function beside(p, w, ground) {
    const [ring] = ground.rings,
      [x0, x1, z0, z1] = ground.box;
    if (!p.some(([x, z], i) => {
      const [a, b] = p[Math.max(0, i - 1)];
      return Math.max(a, x) > x0 && Math.min(a, x) < x1 && Math.max(b, z) > z0 && Math.min(b, z) < z1;
    }) || onGround(p, ring) * unit <= LEAST) return [p];
    if (!ground.wide.has(w)) ground.wide.set(w, widen(ring, (ASIDE + w / 2) / unit));
    const wide = ground.wide.get(w),
      stops = [null, ...meetings(p, wide), null],
      lines = [[]];
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1], stops[i]],
        piece = part(p, a?.[0] ?? 0, b?.[0] ?? p.length - 1);
      if (onGround(piece, ring) * unit <= LEAST / 4) {
        lines.at(-1).push(...piece);
        continue;
      }
      const way = a && b && waysAround(wide, a, b)
        .find((o) => length(o) <= DETOUR * length(piece) && isClear(o, ground, map, unit));
      if (way) lines.at(-1).push(...way);
      else lines.push([]);
    }
    return lines
      .map((line) => line.filter(([x, z], i) => !i || Math.hypot(x - line[i - 1][0], z - line[i - 1][1]) > 1e-6))
      .filter((line) => line.length > 1 && length(line) * unit > STUB);
  }

  for (const road of map.roads) {
    if (road.kind !== "path" || road.bridge) continue;
    let lines = [road.p];
    for (const ground of near(road.box)) lines = lines.flatMap((p) => beside(p, road.w, ground));
    if (lines[0] === road.p) continue;
    if (!lines.length) gone.add(road);
    lines.forEach((p, i) => {
      const o = i ? { ...road } : road;
      o.p = p;
      bounded(o, p);
      if (i) added.push(o);
    });
  }
  return [...map.roads.filter((road) => !gone.has(road)), ...added];
}
