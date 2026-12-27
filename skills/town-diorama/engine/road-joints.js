// Joints between the roads of a map that may have been cut into tiles. Pieces of one
// road miss each other by up to a metre where a tile ends, and a carriageway changes its width
// at once where another way of the same street goes on. Only pieces that end on the same cut,
// from both sides of it and in one direction, are joined; nothing else that happens to lie
// close by is. Lengths are in metres unless noted.

import { indexBoxes } from "./box-index.js";

const CUT = 6; // ends of roads that meet nothing, on the very same line, make it the edge of a tile
const REACH = 1.6; // between two pieces, the most that rounding leaves
const STRAIGHT = 0.85; // cosine between two pieces of one road
const LEAST = 0.3, // difference of two widths that shows
  STEPS = 6,
  LENGTH = [8, 30];
const unmarked = new Set(["path", "rail", "runway"]);

const keyOf = ([x, z]) => `${x},${z}`;
/** Both ends of a road, each with its unit direction into the road. */
function endsOf(road) {
  const { p } = road;
  return [[0, 1], [p.length - 1, p.length - 2]].map(([at, next]) => {
    const [x, z] = p[at],
      [u, v] = p[next],
      l = Math.hypot(u - x, v - z) || 1;
    return { road, at, x, z, dx: (u - x) / l, dz: (v - z) / l };
  });
}
const facing = (a, b) => -(a.dx * b.dx + a.dz * b.dz);

/** Join the pieces of roads that the edges of tiles cut apart, in place. Returns their number. */
export function mendCuts(roads, unit, bound = () => {}) {
  const uses = new Map();
  for (const { p } of roads) for (const q of p) uses.set(keyOf(q), (uses.get(keyOf(q)) ?? 0) + 1);
  const ends = roads.filter(({ p }) => p.length > 1).flatMap(endsOf),
    pairs = [];
  for (const axis of ["x", "z"]) {
    const other = axis === "x" ? "z" : "x",
      way = axis === "x" ? "dx" : "dz",
      lines = new Map();
    for (const end of ends) {
      if (!lines.has(end[axis])) lines.set(end[axis], []);
      lines.get(end[axis]).push(end);
    }
    for (const line of lines.values()) {
      const loose = line.filter((end) => uses.get(keyOf([end.x, end.z])) === 1);
      if (loose.length < CUT) continue;
      for (const a of loose)
        for (const b of loose) {
          if (!(a[way] < 0 && b[way] > 0) || a.road.kind !== b.road.kind) continue;
          if (Boolean(a.road.bridge) !== Boolean(b.road.bridge) || facing(a, b) < STRAIGHT) continue;
          const gap = Math.abs(a[other] - b[other]) * unit;
          if (gap <= REACH) pairs.push({ a, b, gap });
        }
    }
  }
  const joined = new Set();
  for (const { a, b } of pairs.sort((m, n) => m.gap - n.gap)) {
    if (joined.has(a) || joined.has(b)) continue;
    joined.add(a).add(b);
    const middle = [(a.x + b.x) / 2, (a.z + b.z) / 2];
    for (const { road, at } of [a, b]) {
      road.p = road.p.map((q, i) => (i === at ? [...middle] : q));
      bound(road);
    }
  }
  return joined.size / 2;
}

/** The points of `p` with one at each of `marks`, distances in units from its start. */
function withPoints(p, marks) {
  const out = [p[0]];
  let from = 0,
    k = 0;
  for (let i = 1; i < p.length; i++) {
    const [x, z] = p[i - 1],
      l = Math.hypot(p[i][0] - x, p[i][1] - z);
    for (; k < marks.length && marks[k] < from + l - 1e-6; k++) {
      const t = (marks[k] - from) / l;
      if (t > 1e-6) out.push([x + (p[i][0] - x) * t, z + (p[i][1] - z) * t]);
    }
    out.push(p[i]);
    from += l;
  }
  return out;
}

/**
 * Let the wider of two roads that go on in each other narrow down to the other's width. It gets
 * more points and `widths`, one at each of them, while `w` stays what it is elsewhere.
 * Roads for which `skip(road)` is true keep one width, like bridges, and so do those that meet
 * where another street runs through. Returns the number of roads that narrow.
 */
export function taperJoints(roads, unit, skip = ({ bridge }) => bridge) {
  const nodes = new Map(),
    passed = new Set(); // points that a road runs through
  for (const road of roads) {
    if (unmarked.has(road.kind) || road.p.length < 2) continue;
    for (const q of road.p.slice(1, -1)) passed.add(keyOf(q));
    for (const end of endsOf(road)) {
      const k = keyOf([end.x, end.z]);
      if (!nodes.has(k)) nodes.set(k, []);
      nodes.get(k).push(end);
    }
  }
  const tapers = new Map(); // by road: the widths at its start and at its end
  for (const [node, ends] of nodes) {
    // Across another street the width may change at once, and the crossing keeps its corners.
    if (ends.length < 2 || passed.has(node)) continue;
    // Where more than two meet, only a street that goes straight on in one of its own class.
    const pairs = ends.flatMap((a, i) => ends.slice(i + 1).map((b) => [a, b]))
      .filter(([a, b]) => a.road !== b.road && facing(a, b) > STRAIGHT && (ends.length === 2 || a.road.kind === b.road.kind));
    if (pairs.length !== 1) continue;
    const [narrow, wide] = pairs[0].sort((a, b) => a.road.w - b.road.w);
    // Where a street divides, it is as wide as both of its directions, not as one of them.
    if (ends.length > 2 && wide.road.flow && !wide.road.flow.oneway && narrow.road.flow?.oneway) continue;
    if (wide.road.w - narrow.road.w < LEAST || skip(wide.road) || skip(narrow.road)) continue;
    if (!tapers.has(wide.road)) tapers.set(wide.road, {});
    tapers.get(wide.road)[wide.at ? "end" : "start"] = narrow.road.w;
  }
  for (const [road, { start = road.w, end = road.w }] of tapers) {
    const { p, w } = road,
      total = p.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - p[i][0], z - p[i][1]), 0) * unit;
    // A lane goes over about twelve times as far as it moves aside.
    const reach = (narrow) => Math.min(total * 0.48, Math.max(LENGTH[0], Math.min(LENGTH[1], (w - narrow) * 6)));
    const [first, last] = [start, end].map((narrow) => (narrow < w ? reach(narrow) : 0)),
      marks = [];
    for (let i = 1; i <= STEPS; i++) if (first) marks.push((first * i) / STEPS / unit);
    for (let i = 0; i < STEPS; i++) if (last) marks.push((total - last + (last * i) / STEPS) / unit);
    road.p = withPoints(p, marks);
    let from = 0;
    road.widths = road.p.map(([x, z], i) => {
      if (i) from += Math.hypot(x - road.p[i - 1][0], z - road.p[i - 1][1]) * unit;
      // Sums of many pieces end a hair before or beyond the total.
      if (first && from < first) return start + (w - start) * (from / first);
      if (last && total - from < last) return end + (w - end) * Math.max(0, (total - from) / last);
      return w;
    });
  }
  return tapers.size;
}

const CLASSES = ["service", "minor", "tertiary", "secondary", "primary", "trunk", "motorway"], // from the lightest asphalt to the darkest
  ON = 0.5, // from the end of a road to the street that it meets
  UNDER = 0.4; // that its asphalt still reaches into that street
/**
 * The roads that end on a street of a lower class that runs on, as a map from each to { p, ends }: its
 * line up to the kerb of that street, and which ends were not cut. The wider road is darker and is
 * painted last, so that its round end would lie as a dark disc in the middle of the junction.
 * `walks` is the same for its pavement, as { p, ends }. That one stops as well where the lesser street begins there, or
 * it would go around the corner as half a disc, like the end of a blind street.
 */
export function endsAtKerbs(roads, unit) {
  const streets = roads.filter(({ kind, bridge, p }) => CLASSES.includes(kind) && !bridge && p.length > 1),
    near = indexBoxes(streets),
    out = new Map();
  /** Whether a street runs past a place, rather than beginning or ending there. */
  const passes = (p, q) => {
    let least = Infinity;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = p[i - 1],
        [dx, dz] = [p[i][0] - a, p[i][1] - b],
        t = Math.max(0, Math.min(1, ((q[0] - a) * dx + (q[1] - b) * dz) / (dx * dx + dz * dz || 1)));
      least = Math.min(least, Math.hypot(q[0] - a - t * dx, q[1] - b - t * dz) * unit);
    }
    return { on: least < ON, end: [p[0], p.at(-1)].some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) * unit < ON) };
  };
  const rank = ({ kind }) => CLASSES.indexOf(kind);
  for (const road of streets) {
    if (road.widths) continue;
    let { p } = road,
      walk = p;
    const ends = [],
      bends = [];
    for (const last of [false, true]) {
      const q = last ? road.p.at(-1) : road.p[0],
        met = near([q[0], q[0], q[1], q[1]]).filter((o) => o !== road).map((o) => ({ o, ...passes(o.p, q) })).filter(({ on }) => on),
        lower = met.filter(({ o }) => rank(o) < rank(road));
      const through = lower.filter(({ end, o }) => !end || lower.some((n) => n.o !== o && n.end && n.o.kind === o.kind));
      const reach = (list) => (!list.length || met.some(({ o }) => rank(o) >= rank(road)) ? 0 : (Math.max(...list.map(({ o }) => o.w)) / 2 - UNDER) / unit),
        [cut, short] = [through, lower].map(reach),
        rest = cut > 0 ? without(p, cut, last) : null,
        paved = short > 0 ? without(walk, short, last) : null;
      if (rest) p = rest;
      else ends.push(q);
      if (paved) walk = paved;
      else bends.push(q);
    }
    if (bends.length < 2) out.set(road, { p, ends, walks: { p: walk, ends: bends } });
  }
  return out;
}
/** A line without its first or `last` units, or null if there is not much more of it. */
function without(p, length, last) {
  const way = last ? [...p].reverse() : p;
  for (let i = 1, left = length; i < way.length; i++) {
    const [[a, b], [c, d]] = [way[i - 1], way[i]],
      l = Math.hypot(c - a, d - b);
    if (l > left * 1.01) {
      const rest = [[a + ((c - a) * left) / l, b + ((d - b) * left) / l], ...way.slice(i)];
      return last ? rest.reverse() : rest;
    }
    left -= l;
  }
  return null;
}
