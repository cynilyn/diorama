// The ground of an apartment estate. The plan of a town only has its towers and its inner lane. From
// these follow the gate where the lane leaves the street, a ramp down to the parking below, bays along
// the lane and nowhere else, walks from the doors to it, and one lawn all around, with a hedge and
// trees in rows. Everything is decided here once, and all that paints, plants or parks reads it, so
// that no tree stands on a car and no bay on a lawn. Lengths are in metres, points in map units.

import { boxOf, createIndex, gap, inside, meets, signedArea } from "./block-paving.js";
import { createKeepOff } from "./car-park-rules.js";
import { pavementOf } from "./road-metres.js";

const SPARE = 0.6, // behind the pavement of a street
  QUEUE = 7, // from there to the middle of the gate, so that a car waits before it and not on the pavement
  BAY = 5, // the depth of a bay, and the width of two
  LEAST = 2, // pairs of bays in a row, as fewer look forgotten
  MOST = 3, // and before a strip of lawn
  STRIP = 2.4,
  WALL = 3.2, // from a home to a bay
  CORNER = 7.5, // from the end of a lane, or from another one, to the first bay
  APRON = 2.6, // paved around a home
  WALK = 3, // the width of a way to a door
  TO_LANE = 40, // from the middle of a home to the lane before it at most
  EVERY = 8, // between two trees
  CROWN = 0.019; // units, the radius of theirs
/** The ramp to the parking below: its width, that of its roof and the asphalt before it. */
export const RAMP = { wide: 6.4, long: 12, before: 4 };
const tones = { lawn: "#568440", apron: "#cbc4b8", walk: "#dcd4c6" };
const solid = new Set(["playground", "pitch", "water"]);

const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const middleOf = (p) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);

/** The straight stretches of a line as { a, u, l }, l in units. */
function stretches(p) {
  const found = [];
  for (let first = 0, last; first < p.length - 1; first = last) {
    last = first + 1;
    const straight = (i) => p.slice(first + 1, i).every((q) => gap(q, q, p[first], p[i]) < 0.002);
    while (last < p.length - 1 && straight(last + 1)) last++;
    const l = length(p[first], p[last]);
    if (l > 0) found.push({ a: p[first], u: [0, 1].map((k) => (p[last][k] - p[first][k]) / l), l });
  }
  return found;
}

/**
 * The estates of a map, which may have `parks` already, at the `places` that the plan tells, as { area, ring, box, holes, homes, gates, ramp, walks,
 * hedges, trees, park }. `gates` are { x, z, dx, dz, w } for neighborhood.js, `ramp` is { x, z, c, s } with c, s
 * across it and its mouth at x, z, and `park` is a car park in the form of aisle-parks.js.
 */
export function planEstates({ areas, roads, streams, buildings, parks = [] }, places, unit) {
  const off = createKeepOff({ roads, streams, buildings }, unit),
    m = (metres) => metres / unit;
  return places.flatMap((place) => {
    const area = areas.filter(({ kind, rings }) => kind === "residential" && inside(rings, place))
      .sort((p, q) => Math.abs(signedArea(p.rings[0])) - Math.abs(signedArea(q.rings[0])))[0];
    if (!area) return [];
    const ring = area.rings[0],
      within = (p) => p.every((q) => inside([ring], q)),
      box = boxOf(ring),
      near = roads.filter((road) => road.kind !== "path" && !road.bridge && road.box[0] < box[1] && road.box[1] > box[0] && road.box[2] < box[3] && road.box[3] > box[2]),
      lanes = near.filter(({ kind, p }) => kind === "service" && [0.1, 0.3, 0.5, 0.7, 0.9].filter((share) => inside([ring], along(p, share))).length > 2),
      streets = near.filter((road) => !lanes.includes(road)),
      holes = areas.filter(({ kind, rings }) => solid.has(kind) && inside([ring], middleOf(rings[0]))),
      homes = buildings.filter(({ type, p }) => type === 1 && inside([ring], middleOf(p)));
    const taken = createIndex(); // what is decided so far
    const put = (p) => taken.add(boxOf(p), p);
    for (const { rings } of holes) put(rings[0]);
    for (const { ground } of parks) for (const p of ground) put(p);
    /** Whether an outline is free of all that is there, `wall` and `way` metres from homes and lanes, `clear` from the rest. */
    const free = (p, { wall, way, clear = 0.6 }) =>
      within(p) && !off(p, { wall, way }) && ![...taken.near(boxOf(p, m(clear)))].some((o) => meets(p, o, m(clear)));

    // The gate, behind the pavement and a car that waits, and not before the estate begins: its lane may come through the ground of others.
    const gates = lanes.flatMap(({ p, w }) => [p, [...p].reverse()].flatMap((line) => {
      const street = roads.find((o) => o.kind !== "path" && !o.bridge && !lanes.includes(o) && distance(o.p, line[0]) < 0.004),
        long = line.slice(1).reduce((sum, q, i) => sum + length(line[i], q), 0);
      if (!street) return [];
      let rest = m(street.w / 2 + pavementOf(street) + SPARE + QUEUE);
      while (rest < long && !inside([ring], along(line, rest / long))) rest += m(0.5);
      for (let i = 1; i < line.length; i++) {
        const l = length(line[i - 1], line[i]);
        if (rest > l) rest -= l;
        else {
          const [dx, dz] = [0, 1].map((k) => (line[i][k] - line[i - 1][k]) / l);
          return [{ x: line[i - 1][0] + dx * rest, z: line[i - 1][1] + dz * rest, dx, dz, w }];
        }
      }
      return [];
    }));
    for (const { x, z, dx, dz } of gates) put(rect([x, z], [dx, dz], [-9, 5], [-13, 13], m));

    const pieces = lanes.flatMap(({ p, w }) => stretches(p).map((o) => ({ ...o, w })));
    /** An outline beside a lane: from s0 to s1 along it, and from v0 to v1 away from its edge on one side. */
    const beside = ({ a, u, w }, side, s0, s1, v0, v1) => [[s0, v0], [s1, v0], [s1, v1], [s0, v1]].map(([s, v]) =>
      [0, 1].map((k) => a[k] + u[k] * s + (k ? u[0] : -u[1]) * side * m(w / 2 + v)));

    // The way down to the parking below, as close to the gate as it fits.
    let ramp = null;
    for (const piece of pieces)
      for (const side of [-1, 1])
        for (let s = m(RAMP.wide / 2 + 1); s < piece.l - m(RAMP.wide / 2 + 1); s += m(1)) {
          const half = m(RAMP.wide / 2),
            outline = beside(piece, side, s - half, s + half, 0.6, RAMP.before + RAMP.long);
          const [x, z] = beside(piece, side, s, s, RAMP.before, 0)[0],
            d = Math.min(...gates.map((g) => Math.hypot(g.x - x, g.z - z)));
          if (ramp && d >= ramp.d - 1e-6) continue;
          if (free(outline, { wall: 2.5, way: 0.5, clear: 1.5 }))
            ramp = { d, x, z, c: piece.u[0] * side, s: piece.u[1] * side, outline, drive: beside(piece, side, s - half, s + half, -0.4, RAMP.before + 1) };
        }
    if (ramp) put(ramp.outline);

    // Ways from the doors straight to the lane, two of them for a long block.
    const walks = [];
    /** The way from a place along `n` to the edge of the first lane, or null. */
    const toLane = (at, n) => {
      let best = null;
      for (const { a, u, l, w } of pieces) {
        const across = n[0] * u[1] - n[1] * u[0];
        if (Math.abs(across) < 0.7) continue;
        const [x, z] = [a[0] - at[0], a[1] - at[1]],
          d = (x * u[1] - z * u[0]) / across,
          s = (x * n[1] - z * n[0]) / across;
        if (d > 0 && s >= 0 && s <= l && d < (best ?? m(TO_LANE))) best = d - m(w / 2) / Math.abs(across);
      }
      return best;
    };
    const lead = (at, n, from) => {
      const d = toLane(at, n);
      if (d === null || d * unit <= from) return;
      const walk = rect(at, n, [from, d * unit - 0.2], [-WALK / 2, WALK / 2], m);
      if (off(walk, { wall: 0.2, way: 0 }) || (ramp && meets(walk, ramp.outline, m(0.5)))) return;
      walks.push(walk);
      put(walk);
    };
    for (const { p } of homes) {
      const at = middleOf(p),
        [a, b] = p.map((q, i) => [q, p[(i + 1) % p.length]]).sort((o, q) => length(...q) - length(...o))[0],
        l = length(a, b),
        u = [0, 1].map((k) => (b[k] - a[k]) / l),
        deep = Math.max(...p.map((q) => Math.abs((q[1] - at[1]) * u[0] - (q[0] - at[0]) * u[1]))) * unit;
      const sides = [[-u[1], u[0]], [u[1], -u[0]]].map((n) => ({ n, d: toLane(at, n) ?? Infinity })).sort((o, q) => o.d - q.d);
      for (const s of l * unit > 36 ? [-0.25, 0.25] : [0]) lead([0, 1].map((k) => at[k] + u[k] * l * s), sides[0].n, deep + 0.3);
    }
    for (const { rings: [hole], kind } of holes) {
      if (kind !== "playground" || !pieces.length) continue;
      const at = middleOf(hole),
        { u } = pieces.reduce((best, o) => (o.l > best.l ? o : best)),
        deep = Math.max(...hole.map((q) => Math.abs((q[1] - at[1]) * u[0] - (q[0] - at[0]) * u[1]))) * unit;
      for (const n of [[-u[1], u[0]], [u[1], -u[0]]]) lead(at, n, deep + 0.8);
    }

    // Bays on both sides of the lane, in short rows with lawn between them.
    const marks = [],
      grounds = [],
      plots = [];
    for (const piece of pieces)
      for (const side of [-1, 1]) {
        let row = null;
        const close = () => {
          if (row?.lines.length > LEAST) {
            const { s0, s1, lines } = row,
              outline = beside(piece, side, s0, s1, -0.2, BAY + 0.4);
            marks.push(lines);
            grounds.push(outline);
            put(outline);
            const [x, z] = middleOf(outline);
            plots.push({ x, z, c: piece.u[0], s: piece.u[1], a: (s1 - s0) / 2, b: m(BAY + 0.6) / 2 });
          }
          row = null;
        };
        for (let s = m(CORNER); s + m(BAY) < piece.l - m(CORNER); ) {
          const outline = beside(piece, side, s, s + m(BAY), 0.4, BAY + 0.4);
          if (!free(outline, { wall: WALL, way: 0.35, clear: 0.8 })) {
            close();
            s += m(1);
            continue;
          }
          const line = (at) => beside(piece, side, at, at, 0.2, BAY + 0.2).filter((_, i) => !(i % 3));
          row ??= { s0: s, lines: [line(s)] };
          row.lines.push(line((s += m(BAY))));
          row.s1 = s;
          if (row.lines.length <= MOST) continue;
          close();
          s += m(STRIP);
        }
        close();
      }
    if (ramp) {
      grounds.push(ramp.drive);
      const [x, z] = middleOf(ramp.drive);
      plots.push({ x, z, c: ramp.c, s: ramp.s, a: m(RAMP.wide / 2), b: length(ramp.drive[1], ramp.drive[2]) / 2 });
    }

    // A hedge behind the pavement, and trees behind that and along the lanes.
    const turn = Math.sign(signedArea(ring)),
      hedges = [],
      rows = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = length(a, b),
        u = [0, 1].map((k) => (b[k] - a[k]) / l),
        n = [-u[1] * turn, u[0] * turn],
        street = streets.find((o) => distance(o.p, [0, 1].map((k) => (a[k] + b[k]) / 2)) < 0.01);
      if (!street || l < m(2)) return;
      const reach = street.w / 2 + pavementOf(street) + SPARE + 0.9,
        at = (s, v) => [0, 1].map((k) => a[k] + u[k] * s + n[k] * m(v)),
        count = Math.max(1, Math.round((l * unit) / 5));
      for (let k = 0; k < count; k++) {
        const [q, r] = [at((l * k) / count, reach), at((l * (k + 1)) / count, reach)],
          outline = rect(q, u, [0, length(q, r) * unit], [-0.5, 0.5], m);
        if (free(outline, { wall: 1.5, way: 2.8, clear: 0.4 })) hedges.push([q, r]);
      }
      for (let s = m(EVERY / 2); s < l; s += m(EVERY)) rows.push(at(s, reach + 3.2));
    });
    for (const piece of pieces)
      for (const side of [-1, 1])
        for (let s = m(EVERY / 2); s < piece.l; s += m(EVERY)) rows.push(beside(piece, side, s, s, BAY + 3.2, 0)[0], beside(piece, side, s, s, 2.4, 0)[0]);
    const trees = [];
    for (const [x, z] of rows) {
      const spot = rect([x, z], [1, 0], [-1, 1], [-1, 1], m);
      if (trees.some((q) => length(q, [x, z]) < m(EVERY * 0.8)) || !free(spot, { wall: 2.6, way: 1.2, clear: 1.6 })) continue;
      trees.push([x, z, place[0] + place[1], CROWN]);
    }
    const park = grounds.length ? [{ box: boxOf(grounds.flat()), ground: grounds, marks, islands: [], plots }] : [];
    return [{ area, ring, box, holes: holes.map(({ rings }) => rings[0]), homes, gates, ramp, walks, hedges, trees, park }];
  });
}

/** An outline around `at`: `s` metres along u, and `v` across it. */
const rect = (at, u, [s0, s1], [v0, v1], m) =>
  [[s0, v0], [s1, v0], [s1, v1], [s0, v1]].map(([s, v]) => [at[0] + u[0] * m(s) - u[1] * m(v), at[1] + u[1] * m(s) + u[0] * m(v)]);
const distance = (p, q) => Math.min(...p.slice(1).map((b, i) => gap(q, q, p[i], b)));
/** The point at a share of a line. */
function along(p, share) {
  let rest = p.slice(1).reduce((sum, b, i) => sum + length(p[i], b), 0) * share;
  for (let i = 1; i < p.length; i++) {
    const l = length(p[i - 1], p[i]);
    if (rest <= l && l) return [0, 1].map((k) => p[i - 1][k] + ((p[i][k] - p[i - 1][k]) * rest) / l);
    rest -= l;
  }
  return p.at(-1);
}

/** Paint their lawns and walks on a context scaled to map units, or all of them in the tone `bare`. */
export function paintEstates(ctx, estates, { rect: [x, z, w, d], unit, detailed, bare = null }) {
  for (const { ring, box, holes, homes, walks } of estates) {
    if (box[0] > x + w || box[1] < x || box[2] > z + d || box[3] < z) continue;
    const trace = (rings) => {
      ctx.beginPath();
      for (const p of rings) {
        p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
        ctx.closePath();
      }
    };
    ctx.save();
    ctx.fillStyle = bare ?? tones.lawn;
    trace([ring, ...holes]);
    ctx.fill("evenodd");
    if (!bare) {
      ctx.lineJoin = "miter";
      ctx.lineWidth = (2 * APRON) / unit;
      ctx.strokeStyle = tones.apron;
      trace(homes.map(({ p }) => p));
      ctx.stroke();
      if (detailed) {
        ctx.fillStyle = tones.walk;
        trace(walks);
        ctx.fill("nonzero");
      }
    }
    ctx.restore();
  }
}
