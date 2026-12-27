// Car parks that the plan does not name, but whose aisles it has: service lanes side by side, as far
// apart as two rows of bays need. The asphalt between them, the bays and the parked cars follow from
// those lanes, unlike the car parks of lot-surface.js and works-yard.js. Those with an outline of
// their own are in mapped-parks.js.
// Painted into the terrain textures of region.js below its roads. Lengths are in metres.

import { boxOf, createIndex, gap, inside, meets } from "./block-paving.js";
import { createKeepOff, createParkingEvidence, isHome } from "./car-park-rules.js";

const BESIDE = [13.8, 21.5], // from the middle of an aisle to that of the next one
  LONG = 20, // that two aisles run side by side at least
  STRAIGHT = 0.03, // sine of the largest turn within an aisle, and between two of them
  BENT = 0.4, // that a long aisle may stray from its line, as many small turns add up
  EDGE = 2.6, // from the middle of an aisle to its bays
  DEEP = [4.2, 5], // a bay
  PAIR = 5, // the width of two bays
  TURN = 3.5, // free at both ends of a strip, as cars turn there from one aisle into the next
  TIED = 9, // from the end of a strip to the lane that joins its aisles there
  LEAST = 3, // pairs of bays that make a strip
  ISLAND = 1.2, // between two rows of bays, from which something is planted there
  OWNER = 60; // to the building that a strip belongs to
/** What the map draws on top of its land and nobody parks on. */
const kept = new Set(["water", "pitch", "playground", "wood", "grass", "farmland", "golf", "cemetery", "sand"]);
/** Those that are small, or that nobody parks on by a wheel. */
const solid = new Set(["water", "pitch", "playground"]);
export const parkTones = { asphalt: "#858b8d", kerb: "#d5d1c6", bay: "#e8e6de", island: "#4f7f3b" };

/** Straight stretches of the service lanes, as { x, z, c, s, l } with l in units. */
function aislesOf(roads, unit) {
  const found = [];
  for (const { p, kind, bridge, estimated } of roads) {
    if (kind !== "service" || bridge || estimated) continue;
    const way = (i) => Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]);
    for (let first = 0, last; first < p.length - 1; first = last) {
      last = first + 1;
      const from = way(last);
      const goesOn = (i) =>
        Math.cos(way(i) - from) > 0 && Math.abs(Math.sin(way(i) - from)) < STRAIGHT &&
        p.slice(first + 1, i).every((q) => gap(q, q, p[first], p[i]) * unit < BENT);
      while (last < p.length - 1 && goesOn(last + 1)) last++;
      const [x, z] = p[first],
        l = Math.hypot(p[last][0] - x, p[last][1] - z);
      if (l * unit >= LONG) found.push({ x, z, c: (p[last][0] - x) / l, s: (p[last][1] - z) / l, l });
    }
  }
  return found;
}
/** A point `u` along an aisle and `v` to its side, both in units. */
const at = ({ x, z, c, s }, u, v) => [x + u * c - v * s, z + u * s + v * c];
const from = ({ x, z, c, s }, [px, pz]) => [(px - x) * c + (pz - z) * s, (pz - z) * c - (px - x) * s];

/**
 * The strips between two aisles as { p, q, side, from, to, gap }: `p` has `q` on its `side`, and
 * they lie beside each other from `from` to `to` along p. Only the nearest ones count.
 */
function stripsOf(aisles, unit) {
  const near = createIndex(),
    strips = [];
  const ends = (o) => [at(o, 0, 0), at(o, o.l, 0)];
  for (const o of aisles) near.add(boxOf(ends(o)), o);
  const order = new Map(aisles.map((o, i) => [o, i]));
  for (const p of aisles)
    for (const q of near.near(boxOf(ends(p), BESIDE[1] / unit))) {
      if (order.get(q) <= order.get(p) || Math.abs(p.c * q.s - p.s * q.c) > STRAIGHT) continue;
      const [a, b] = ends(q).map((o) => from(p, o)),
        gap = Math.abs(a[1] + b[1]) / 2 * unit,
        start = Math.max(0, Math.min(a[0], b[0])),
        end = Math.min(p.l, Math.max(a[0], b[0]));
      if (gap < BESIDE[0] || gap > BESIDE[1] || (end - start) * unit < LONG) continue;
      const reach = (u) => a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]);
      strips.push({ p, q, side: Math.sign(a[1]), from: start, to: end, gap, reach });
    }
  return strips;
}

/**
 * The car parks of a map as { box, ground, marks, islands, plots }: outlines of asphalt, rows of
 * lines between two bays each, outlines of planted strips, and rectangles { x, z, c, s, a, b }
 * around it all with half their size. Points are in units. `taken(box, outline)` tells what
 * else keeps bays away, such as a slope. `outlines` are car parks as { ring } that are mapped:
 * aisles inside need no other sign.
 */
export function planAisleParks({ areas, roads, buildings, streams }, unit, taken = () => false, outlines = []) {
  const aisles = aislesOf(roads, unit),
    strips = stripsOf(aisles, unit);
  if (!strips.length) return [];
  const blocked = createKeepOff({ roads, streams, buildings }, unit),
    mayPark = createParkingEvidence(buildings, unit),
    lands = createIndex(),
    solids = createIndex(),
    laid = createIndex(), // bays that are there already
    walls = createIndex(),
    paths = createIndex(),
    spots = createIndex(),
    lanes = createIndex();
  areas.forEach(({ kind, rings }, order) => {
    const box = boxOf(rings[0]);
    lands.add(box, { kind, rings, order });
    if (solid.has(kind)) solids.add(box, rings[0]);
  });
  for (const b of buildings) walls.add(boxOf(b.p, OWNER / unit), b);
  for (const { p, w, kind } of roads)
    if (kind === "path") for (let i = 1; i < p.length; i++) paths.add(boxOf([p[i - 1], p[i]], w / 2 / unit), { a: p[i - 1], b: p[i], w });
  // Strips on both sides of one aisle. On the same side are two pieces of a lane that is one aisle.
  const sideAt = (strip, aisle) => {
    const { x, z, c, s, l } = strip.p === aisle ? strip.q : strip.p;
    return Math.sign(from(aisle, [x + (c * l) / 2, z + (s * l) / 2])[1]);
  };
  const beside = (a, b) => a !== b && [a.p, a.q].some((o) => (o === b.p || o === b.q) && sideAt(a, o) !== sideAt(b, o));
  const combs = new Set(),
    pairs = strips.filter((o) => !strips.some((b) => beside(o, b) && combs.add(o)));
  for (const { p, from: start, to: end } of pairs)
    for (const u of [start, end]) spots.add(boxOf([at(p, u, 0)], (BESIDE[1] + TIED) / unit), p);
  for (const { p, kind, bridge } of roads)
    if (!bridge && kind !== "path" && kind !== "rail" && [...spots.near(boxOf(p))].length)
      for (let i = 1; i < p.length; i++) lanes.add(boxOf([p[i - 1], p[i]]), [p[i - 1], p[i]]);
  /** What the map draws at a place, the topmost of it. */
  const landAt = (q) => {
    let top = null;
    for (const o of lands.near(boxOf([q])))
      if ((!top || o.order > top.order) && inside(o.rings, q)) top = o;
    return top;
  };
  /** Whether a footpath meets an outline: nothing is planted where people walk between the cars. */
  const walked = (ring) => [...paths.near(boxOf(ring))].some(({ a, b, w }) =>
    inside([ring], a) || ring.some((q, i) => gap(q, ring[(i + 1) % ring.length], a, b) * unit < w / 2));
  /** Whether a lane joins both aisles of a strip near its start or its end. */
  function tied({ p, side, gap }, u, out) {
    const middle = (side * gap) / 2 / unit,
      [a, b] = [at(p, u - (out * TURN) / unit, middle), at(p, u + (out * TIED) / unit, middle)];
    const turn = ([ax, az], [bx, bz], [x, z]) => Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
    return [...lanes.near(boxOf([a, b]))].some(([c, d]) => turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b));
  }
  const mapped = createIndex();
  for (const { ring } of outlines) mapped.add(boxOf(ring), ring);
  const known = ({ p, side, gap, from: start, to: end }) => {
    const middle = at(p, (start + end) / 2, (side * gap) / 2 / unit);
    return [...mapped.near(boxOf([middle]))].some((ring) => inside([ring], middle));
  };
  /** A block whose cars are all below it has no car park beside it either, see car-park-rules.js. */
  function wanted({ p, side, gap, from: start, to: end }) {
    const middle = at(p, (start + end) / 2, (side * gap) / 2 / unit);
    let owner = null;
    for (const b of walls.near(boxOf([middle]))) {
      const d = Math.min(...b.p.map(([x, z]) => Math.hypot(x - middle[0], z - middle[1])));
      if (d * unit < OWNER && !(owner?.d <= d)) owner = { d, b };
    }
    return !owner || !isHome(owner.b) || mayPark(owner.b);
  }
  // Two lanes side by side may be the ways around a row of houses. Three of them are a car park,
  // and so are two that are joined at both ends.
  const found = strips.filter((o) => known(o) || (combs.has(o) || (tied(o, o.from, -1) && tied(o, o.to, 1))) && wanted(o));

  /**
   * Bays along one side of an aisle, where nothing is in their way: their `marks`, and `plots`
   * with their asphalt out to the middle of the aisle.
   */
  function row(aisle, side, start, end, deep, land) {
    const n = Math.floor(((end - start) * unit - 2 * TURN) / PAIR),
      first = (start + end) / 2 - (n * PAIR) / 2 / unit,
      marks = [],
      free = [];
    for (let i = 0; i < n; i++) {
      const [u0, u1] = [first + (i * PAIR) / unit, first + ((i + 1) * PAIR) / unit],
        [v0, v1] = [EDGE, EDGE + deep].map((v) => (side * v) / unit),
        outline = [at(aisle, u0, v0), at(aisle, u1, v0), at(aisle, u1, v1), at(aisle, u0, v1)];
      const box = boxOf(outline),
        near = (index, metres) => [...index.near(box)].some((o) => meets(outline, o, metres / unit));
      if (blocked(outline, { wall: 0.6, way: 0.4 }) || near(solids, 0.6) || near(laid, 0.2) || taken(box, outline)) continue;
      const ground = landAt(at(aisle, (u0 + u1) / 2, (v0 + v1) / 2));
      if (kept.has(ground?.kind) || (land !== undefined && ground !== land)) continue;
      // Nor may a corner lie on a lawn. They count from a little further inside.
      if ([[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]].some(([k, n]) => kept.has(landAt(at(aisle, u0 + (u1 - u0) * k, v0 + (v1 - v0) * n))?.kind))) continue;
      const line = (u) => [at(aisle, u, v0), at(aisle, u, v1)];
      if (free.at(-1)?.[1] === i) free.at(-1)[1] = i + 1;
      else {
        free.push([i, i + 1]);
        marks.push([line(u0)]);
      }
      marks.at(-1).push(line(u1));
    }
    const plots = free.map(([a, b]) => {
      const [u0, u1] = [a, b].map((i) => first + (i * PAIR) / unit),
        wide = (EDGE + deep + 0.4) / unit,
        [x, z] = at(aisle, (u0 + u1) / 2, (side * wide) / 2);
      return { x, z, c: aisle.c, s: aisle.s, a: (u1 - u0) / 2 + 0.5 / unit, b: wide / 2 };
    });
    const lay = () => {
      for (const line of marks) {
        const ring = [line[0][0], line.at(-1)[0], line.at(-1)[1], line[0][1]];
        laid.add(boxOf(ring), ring);
      }
    };
    return { marks, plots, lay, count: free.reduce((sum, [a, b]) => sum + b - a, 0) };
  }
  const outlineOf = ({ a, b, ...o }) => [at(o, -a, -b), at(o, a, -b), at(o, a, b), at(o, -a, b)];
  const parks = [],
    used = new Map(); // the sides of each aisle that have a strip
  for (const { p, q, side, from: start, to: end, gap, reach } of found) {
    const least = Math.min(Math.abs(reach(start)), Math.abs(reach(end))) * unit,
      deep = Math.min(DEEP[1], least / 2 - EDGE);
    if (deep < DEEP[0]) continue;
    const across = [start, end].map((u) => from(q, at(p, u, reach(u)))[0]).sort((a, b) => a - b),
      back = from(q, at(p, (start + end) / 2, 0))[1];
    const rows = [row(p, side, start, end, deep), row(q, Math.sign(back), ...across, deep)];
    if (rows[0].count + rows[1].count < 2 * LEAST) continue;
    const plots = rows.flatMap((o) => o.plots),
      room = gap - 2 * (EDGE + deep);
    const islands = [];
    if (room >= ISLAND)
      for (const { x, z, a } of rows[0].plots) {
        const [u] = from(p, [x, z]),
          half = (room / 2 - 0.3) / unit,
          n = Math.max(1, Math.round((2 * a * unit) / PAIR));
        const outline = (k0, k1) => {
          const [u0, u1] = [k0, k1].map((k) => u - a + (2 * a * k) / n),
            [v0, v1] = [u0, u1].map((o) => reach(o) / 2);
          return [at(p, u0, v0 - half), at(p, u1, v1 - half), at(p, u1, v1 + half), at(p, u0, v0 + half)];
        };
        for (let k = 0, first = 0; k <= n; k++) {
          if (k < n && !walked(outline(k, k + 1))) continue;
          if (k > first) islands.push(outline(first, k));
          first = k + 1;
        }
      }
    for (const [o, way] of [[p, side], [q, Math.sign(back)]]) used.set(o, [...(used.get(o) ?? []), way]);
    const middle = at(p, (start + end) / 2, reach((start + end) / 2) / 2);
    for (const o of rows) o.lay();
    parks.push({ marks: rows.flatMap((o) => o.marks), plots, islands, ground: plots.map(outlineOf), land: landAt(middle), ends: [[p, start, end], [q, ...across]] });
  }
  // The outermost aisles have bays on their other side as well, if there is room.
  for (const park of [...parks])
    for (const [aisle, start, end] of park.ends)
      for (const side of [-1, 1]) {
        if (used.get(aisle).includes(side)) continue;
        used.get(aisle).push(side);
        const { marks, plots, count, lay } = row(aisle, side, start, end, DEEP[1], park.land);
        if (count < LEAST) continue;
        lay();
        parks.push({ marks, plots, islands: [], ground: plots.map(outlineOf), ends: [] });
      }
  return parks.map(({ marks, plots, islands, ground }) => ({ box: boxOf(ground.flat()), marks, plots, islands, ground }));
}

/** Those of `parks` that meet a `rect` of the map. */
export const parksIn = (parks, [x, z, w, d]) =>
  parks.filter(({ box: b }) => b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z);

/**
 * Paint them on a context scaled to map units. The kerb goes around all of the asphalt, and the
 * aisles are drawn on top as the lanes that they are. Planting only needs to see the asphalt.
 */
export function paintAisleParks(ctx, parks, { rect, unit, detailed, bare = null }) {
  const seen = parksIn(parks, rect);
  if (!seen.length) return;
  function trace(lines, close = true) {
    ctx.beginPath();
    for (const line of lines) {
      line.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      if (close) ctx.closePath();
    }
  }
  ctx.save();
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  for (const { ground, marks, islands } of [
    { ground: seen.flatMap((o) => o.ground), marks: detailed && !bare ? seen.flatMap((o) => o.marks) : [], islands: seen.flatMap((o) => o.islands) },
  ]) {
    trace(ground);
    if (detailed) {
      ctx.strokeStyle = parkTones.kerb;
      ctx.lineWidth = 0.8 / unit;
      ctx.stroke();
    }
    ctx.fillStyle = bare ?? parkTones.asphalt;
    ctx.fill("nonzero");
    if (!detailed || bare) continue;
    trace(islands);
    ctx.strokeStyle = parkTones.kerb;
    ctx.lineWidth = 0.6 / unit;
    ctx.stroke();
    ctx.fillStyle = parkTones.island;
    ctx.fill("nonzero");
    // Every other line lies between two of the marks, and one more runs behind the bays.
    const lines = marks.flatMap((row) => [
      ...row, ...row.slice(1).map((b, i) => [0, 1].map((k) => [0, 1].map((m) => (b[k][m] + row[i][k][m]) / 2))),
      [row[0][1], row.at(-1)[1]],
    ]);
    trace(lines, false);
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = parkTones.bay;
    ctx.lineWidth = 0.18 / unit;
    ctx.stroke();
  }
  ctx.restore();
}
