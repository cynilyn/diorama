// Both directions of a divided road, where the map draws them closer to each other than their
// lanes are wide. Each gives way to its outside, as far as buildings and other streets leave room,
// and comes back gently. Lengths are in metres unless noted, and points in units.
import { inside } from "./block-paving.js";
import { indexBoxes } from "./box-index.js";
import { pavementOf } from "./road-metres.js";

const DIVIDED = new Set(["motorway", "trunk", "primary", "secondary", "tertiary"]);
const STEP = 12, // between two places that are looked at
  MERGE = 4, // lines closer than this are about to join
  APART = 0.4, // that stay free between two carriageways
  BARRIER = 1.8, // and between those of a motorway, see MEDIAN in interchange-detail.js
  SLOPE = 30, // along the road for each metre aside
  LEAST = 0.25, // that is worth a move
  MOST = 4.2,
  FADE = 45, // on which a road that joins one that moved follows it
  SPARE = 0.5, // between a pavement and a building
  SAME = 0.97; // cosine between two lines that run side by side

/** A number for a point, the same within a centimetre. */
const keyOf = ([x, z]) => Math.round(x * 1e4) * 1e7 + Math.round(z * 1e4);

/** The points of a line with more of them, so that none is further than STEP from the next. */
function dense(p, unit) {
  const out = [];
  for (let i = 0; i < p.length; i++) {
    if (i) {
      const [a, b] = [p[i - 1], p[i]],
        n = Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) * unit) / STEP);
      for (let k = 1; k < n; k++) out.push({ q: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] });
    }
    out.push({ q: p[i], own: true });
  }
  // The way of the traffic at each of them, from the points before and behind.
  out.forEach((o, i) => {
    const [a, b] = [out[Math.max(0, i - 1)].q, out[Math.min(out.length - 1, i + 1)].q],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    [o.u, o.v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  return out;
}

/** The pieces of some roads, found by the place beside which they run. */
function segments(roads, unit) {
  const list = roads.flatMap((road) => road.p.slice(1).flatMap((b, i) => {
    const a = road.p[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!l) return [];
    return [{
      road, a, u: (b[0] - a[0]) / l, v: (b[1] - a[1]) / l, l,
      box: [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])],
    }];
  }));
  const near = indexBoxes(list, 0.5);
  /** Those that run alongside a place within `reach`: metres to the right of u, v and their direction. */
  return function beside([x, z], u, v, reach, own) {
    const r = reach / unit;
    return near([x - r, x + r, z - r, z + r]).flatMap((s) => {
      const along = s.u * u + s.v * v;
      // One road may turn at its end and come back as the other direction.
      if ((s.road === own && along > 0) || Math.abs(along) < SAME) return [];
      const [dx, dz] = [x - s.a[0], z - s.a[1]],
        t = dx * s.u + dz * s.v;
      if (t < 0 || t > s.l) return [];
      const [px, pz] = [s.a[0] + s.u * t - x, s.a[1] + s.v * t - z];
      return [{ road: s.road, along: Math.sign(along), right: (pz * u - px * v) * unit }];
    });
  };
}

/**
 * Part both directions of `roads` where their lanes lie on each other, in place. All that meets
 * them stays joined to them. `fixed` are points that do not move, like the mouths of tunnels.
 * Roads that moved tell in `parted` how many metres at most. Returns their number. In units of the map, x to the east and z to the south,
 * the right hand of someone who walks along [u, v] is [-v, u].
 */
export function partCarriageways({ roads, buildings = [] }, unit, { fixed = [], bound = (road, p) => Object.assign(road, { p }) } = {}) {
  const twins = roads.filter((r) => DIVIDED.has(r.kind) && r.flow?.oneway && !r.ramp && !r.passage && r.p.length > 1),
    beside = segments(twins, unit),
    streets = segments(roads.filter((r) => r.kind !== "path"), unit),
    built = indexBoxes(buildings);
  // Where one direction lies on the other, and how far it has to go to its right.
  const wants = [];
  for (const road of twins) {
    if (road.flow.bus) continue;
    const way = road.flow.oneway;
    for (const { q, u, v } of dense(road.p, unit)) {
      let deep = 0,
        aside = 0;
      for (const o of beside(q, u, v, 24, road)) {
        if (o.along * way * o.road.flow.oneway > 0) continue;
        const gap = Math.abs(o.right);
        if (gap < MERGE) {
          deep = 0;
          break;
        }
        const lap = (road.w + o.road.w) / 2 + (road.kind === "motorway" ? BARRIER : APART) - gap;
        if (lap <= deep) continue;
        deep = lap;
        aside = -Math.sign(o.right) * Math.min(MOST, o.road.flow.bus ? lap : lap / 2);
      }
      if (Math.abs(aside) > LEAST) wants.push({ road, q, u, v, aside, box: [q[0], q[0], q[1], q[1]] });
    }
  }
  if (!wants.length) return 0;
  const reach = (MOST * SLOPE) / unit,
    around = indexBoxes(wants);
  const still = new Map(); // where two directions become one, by the point
  const ends = new Map();
  for (const road of twins)
    for (const [i, k] of [[0, 1], [road.p.length - 1, road.p.length - 2]]) {
      const [q, o] = [road.p[i], road.p[k]],
        l = Math.hypot(o[0] - q[0], o[1] - q[1]) || 1,
        end = { u: (o[0] - q[0]) / l, v: (o[1] - q[1]) / l, out: (i ? -1 : 1) * road.flow.oneway },
        key = keyOf(q);
      // Two that go on on the same side of a point, one to it and one away from it.
      for (const other of ends.get(key) ?? []) if (end.u * other.u + end.v * other.v > 0.8 && end.out !== other.out) still.set(key, q);
      if (!ends.has(key)) ends.set(key, []);
      ends.get(key).push(end);
    }
  const stops = [...still.values(), ...fixed].map((q) => ({ q, box: [q[0], q[0], q[1], q[1]] })),
    stopsNear = indexBoxes(stops);

  /** Metres to the right that a place of a carriageway goes. */
  function shift(road, { q, u, v }) {
    const box = [q[0] - reach, q[0] + reach, q[1] - reach, q[1] + reach],
      found = around(box);
    if (!found.length) return 0;
    let [right, left] = [0, 0];
    const way = road.flow.oneway;
    for (const o of found) {
      if ((o.u * u + o.v * v) * way * o.road.flow.oneway < 0.8) continue;
      const [dx, dz] = [(q[0] - o.q[0]) * unit, (q[1] - o.q[1]) * unit];
      if (Math.abs(dz * u - dx * v) > 6) continue; // another carriageway of the same direction
      const same = Math.sign(o.u * u + o.v * v),
        aside = o.aside * same,
        rest = Math.abs(aside) - Math.hypot(dx, dz) / SLOPE;
      if (aside > 0) right = Math.max(right, rest);
      else left = Math.max(left, rest);
    }
    let aside = right - left;
    if (!aside) return 0;
    for (const o of stopsNear(box)) aside = Math.sign(aside) * Math.min(Math.abs(aside), (Math.hypot(q[0] - o.q[0], q[1] - o.q[1]) * unit) / SLOPE);
    return aside;
  }
  /** How much of that there is room for. What joins the road nearby comes along. */
  function free(road, nodes, { q, u, v }, aside) {
    const side = Math.sign(aside),
      joins = (o) => [o.p[0], o.p.at(-1)].some((e) => nodes.has(keyOf(e)) && Math.hypot(e[0] - q[0], e[1] - q[1]) * unit < FADE);
    let room = Math.abs(aside);
    for (const o of streets(q, u, v, 30, road)) {
      if (o.right * side < 1.5 || joins(o.road)) continue;
      room = Math.min(room, Math.max(0, o.right * side - (road.w + o.road.w) / 2 - APART));
    }
    for (; room > 0.05; room -= 0.4) {
      const m = (side * (road.w / 2 + pavementOf(road) + SPARE + room)) / unit,
        [x, z] = [q[0] - v * m, q[1] + u * m];
      if (!built([x, x, z, z]).some(({ p }) => inside([p], [x, z]))) break;
    }
    return side * Math.max(0, room);
  }

  const moved = new Map(), // by the point that a road had
    lines = new Map();
  for (const road of twins) {
    if (road.flow.bus) continue;
    const line = dense(road.p, unit);
    for (const o of line) o.aside = shift(road, o);
    if (line.some(({ aside }) => aside)) {
      const nodes = new Set(road.p.map(keyOf));
      for (const o of line) if (o.aside) o.aside = free(road, nodes, o, o.aside);
      // Where there is less room it begins to turn earlier.
      for (const order of [line, [...line].reverse()])
        order.forEach((o, i) => {
          if (!i) return;
          const last = order[i - 1],
            most = Math.abs(last.aside) + (Math.hypot(o.q[0] - last.q[0], o.q[1] - last.q[1]) * unit) / SLOPE;
          if (Math.abs(o.aside) > most) o.aside = Math.sign(o.aside) * most;
        });
      lines.set(road, line);
    }
    for (const o of line) {
      if (!o.own) continue;
      // Pieces that go on in each other agree on the smaller move.
      const by = [-o.v * o.aside, o.u * o.aside].map((m) => m / unit),
        key = keyOf(o.q),
        known = moved.get(key);
      if (!known || Math.hypot(...known) > Math.hypot(...by)) moved.set(key, by);
    }
  }
  if (!lines.size) return 0;
  // What joins them follows on its first metres.
  const follows = new Map();
  for (const road of roads) {
    if (lines.has(road)) continue;
    const pulls = road.p.filter((q) => {
      const by = moved.get(keyOf(q));
      return by && (by[0] || by[1]);
    });
    if (!pulls.length) continue;
    for (const q of road.p) {
      const key = keyOf(q);
      if (moved.has(key)) continue;
      for (const o of pulls) {
        const part = 1 - (Math.hypot(q[0] - o[0], q[1] - o[1]) * unit) / FADE,
          by = moved.get(keyOf(o)).map((m) => m * part);
        if (part > 0 && Math.hypot(...by) > Math.hypot(...(follows.get(key) ?? [0, 0]))) follows.set(key, by);
      }
    }
  }
  for (const [key, by] of moved) if (by[0] || by[1]) follows.set(key, by);
  let count = 0;
  for (const road of roads) {
    const line = lines.get(road) ?? (road.p.some((q) => follows.has(keyOf(q))) && road.p.map((q) => ({ q, own: true })));
    if (!line) continue;
    let most = 0;
    const p = line.map(({ q, own, u, v, aside }) => {
      const by = own ? follows.get(keyOf(q)) : [(-v * aside) / unit, (u * aside) / unit];
      if (!by) return { q, own };
      most = Math.max(most, Math.hypot(...by) * unit);
      return { q: [q[0] + by[0], q[1] + by[1]], own };
    });
    if (!most) continue;
    road.parted = most;
    bound(road, thin(p, unit));
    count++;
  }
  return count;
}

/** Without the points that were only added to look at, unless the line turns there. */
function thin(points, unit) {
  const out = [points[0].q];
  let from = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[from].q, points[i].q],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      far = points.slice(from + 1, i).some(({ q }) => Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) * unit / l > 0.03);
    if (far && from < i - 1) {
      out.push(points[i - 1].q);
      from = i - 1;
    }
    if (points[i].own) {
      out.push(points[i].q);
      from = i;
    }
  }
  return out;
}
