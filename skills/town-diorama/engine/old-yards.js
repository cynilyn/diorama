// The yards of old houses: swept earth within a wall under tiles, a gate, stepping stones to the
// main house and jars in a corner. Below a roof of straw the wall is one of field stones, and two
// posts do for a gate. Houses that stand close together, such as those of a temple, share a yard.
// Where a way crosses the wall there is a gate, so that nobody has to climb over it.

import { Color } from "three";
import { inside } from "./block-paving.js";
import { footprint } from "./building-types.js";
import { axisOf } from "./known-places.js";
import { pavementOf } from "./road-metres.js";

const TOGETHER = 12, // metres between two houses that share a yard
  MARGINS = [6, 5, 4, 3, 2.2], // metres from the houses to the wall, the first that fits
  PIECE = 3, // metres of a wall at most, which goes down a slope in steps
  OPEN = 2.8, // metres of a gate, and at least of the gap for a way
  STEEP = 0.3, // slope of a yard at most
  GAP = 6, // metres of a wall at most that stay open for a path, besides the gates
  LANE = 1.2, // metres from the wall to a street
  APART = 1, // metres between two yards
  BEFORE = 2.5, // metres before a gate that stay clear
  PAGODA = { clear: 1.9, wall: 1.7, gate: 4, apart: 2.7 }; // metres from its middle to a house, the wall and a gate, and to the lantern beside it
const tone = (hex) => new Color(hex);
const earth = { swept: "#d8c9a6", worn: "#cfbe98", rim: "#bfae88" };
const LIT = -3; // as in known-detail.js
const C = {
  stone: ["#a39d90", "#b0aa9c", "#948f84"].map(tone), plaster: tone("#e4dccb"), tiles: tone("#4c5357"), ridge: tone("#5a6165"),
  timber: tone("#6b4a33"), door: tone("#80583c"), jars: ["#5b3a2a", "#6a4532", "#4a3026"].map(tone), step: tone("#bdb7a9"), granite: tone("#c4beb1"), shade: tone("#a8a295"), post: tone("#8f4334"), paint: tone("#4f8a76"), flame: tone("#e2c594"),
};
const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const foot = (p, x, z) => {
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1][0],
      b = p[i - 1][1],
      c = p[i][0],
      d = p[i][1],
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))),
      u = x - a - t * (c - a),
      v = z - b - t * (d - b);
    if (Math.abs(u) < best && Math.abs(v) < best) best = Math.min(best, Math.hypot(u, v));
  }
  return best;
};
/** How far along a → b, from 0 to 1, it meets c → d, or null. */
function meet([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const [ux, uz, vx, vz] = [bx - ax, bz - az, dx - cx, dz - cz],
    k = ux * vz - uz * vx;
  if (!k) return null;
  const t = ((cx - ax) * vz - (cz - az) * vx) / k,
    s = ((cx - ax) * uz - (cz - az) * ux) / k;
  return t >= 0 && t <= 1 && s >= 0 && s <= 1 ? t : null;
}

/** How far two outlines are from each other. */
const apart = (a, b) => Math.min(...[[a, b], [b, a]].flatMap(([o, q]) => q.p.map(([x, z]) => foot([...o.p, o.p[0]], x, z))));

/** Old houses in groups that stand close together. */
function groupsOf(buildings, unit) {
  const groups = [];
  for (const b of buildings) {
    if (b.known?.kind !== "hanok") continue;
    const near = groups.filter((g) => g[0].known.place === b.known.place && g.some((o) => apart(o, b) * unit < TOGETHER && !(o.known.straw && b.known.straw)));
    for (const g of near) groups.splice(groups.indexOf(g), 1);
    groups.push([...near.flat(), b]);
  }
  return groups;
}

/**
 * The yards of the old houses among `buildings` as { houses, main, ring, box, gates, straw, jars, steps }, with the
 * gates as { side, s, wide, way }. A yard that has no room between streets, water and other houses is left out.
 */
export function planOldYards({ buildings, roads }, { unit, vertical, ground, wet = () => false, bound = (o) => o }) {
  const yards = [];
  for (const group of groupsOf(buildings, unit)) {
    const main = group.toSorted((a, b) => footprint(b.p, unit) - footprint(a.p, unit))[0],
      [ux, uz] = axisOf(main.p),
      own = new Set(group),
      points = group.flatMap(({ p }) => p),
      span = [[ux, uz], [-uz, ux]].map(([i, j]) => {
        const list = points.map(([x, z]) => (x * i + z * j) * unit);
        return [Math.min(...list), Math.max(...list)];
      }),
      reach = Math.max(...span.map(([a, b]) => b - a)) + 40,
      [mx, mz] = [0, 1].map((k) => points.reduce((sum, q) => sum + q[k], 0) / points.length),
      close = ({ p }) => p.some((q, i) => foot([q, p[(i + 1) % p.length]], mx, mz) * unit < reach),
      others = buildings.filter((b) => !own.has(b) && close(b)),
      ways = roads.filter(({ p }) => foot(p, mx, mz) * unit < reach),
      at = (s, t) => [(s * ux - t * uz) / unit, (s * uz + t * ux) / unit],
      // Two old houses side by side share what lies between them.
      half = (Math.min(Infinity, ...others.filter(({ known }) => known?.kind === "hanok").flatMap((o) => group.map((b) => apart(o, b) * unit))) - APART) / 2;
    const margins = [...MARGINS.filter((n) => n < half), ...(half > MARGINS.at(-1) && half < MARGINS[0] ? [half] : [])].sort((a, b) => b - a);
    // Rather a smaller yard than one whose wall is left open where a path grazes it.
    search: for (const [margin, most] of [0, GAP].flatMap((most) => margins.map((margin) => [margin, most]))) {
      const [[s0, s1], [t0, t1]] = span.map(([a, b]) => [a - margin, b + margin]),
        ring = [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)],
        sides = ring.map((a, i) => {
          const b = ring[(i + 1) % 4],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit;
          return { a, b, l, way: [((b[0] - a[0]) * unit) / l, ((b[1] - a[1]) * unit) / l] };
        }),
        on = ({ a, way }, s, out = 0) => [a[0] + (way[0] * s + way[1] * out) / unit, a[1] + (way[1] * s - way[0] * out) / unit];
      const line = sides.flatMap((side) => Array.from({ length: Math.ceil(side.l) }, (_, s) => on(side, s))),
        free = line.every(([x, z]) => !wet(x, z) &&
          others.every(({ p }) => !inside([p], [x, z]) && foot([...p, p[0]], x, z) * unit > 1) &&
          ways.every(({ kind, p, w }) => kind === "path" || foot(p, x, z) * unit > w / 2 + Math.max(LANE, pavementOf({ kind }) + 0.2))) &&
          others.every(({ p }) => !inside([ring], p[0])) &&
          ways.every(({ kind, p }) => kind === "path" || !p.some((q) => inside([ring], q))) &&
          yards.every((o) => !line.some((q) => inside([o.ring], q) || foot([...o.ring, o.ring[0]], ...q) * unit < APART * 0.7) && !o.ring.some((q) => inside([ring], q)) &&
            o.gates.every(({ side, s }) => {
              const q = o.on(o.sides[side], s, BEFORE / 2);
              return !inside([ring], q) && foot([...ring, ring[0]], ...q) * unit > BEFORE / 2;
            }));
      if (!free) continue;
      const high = line.map((q) => ground(...q) / vertical);
      if (Math.max(...high) - Math.min(...high) > STEEP * Math.hypot(s1 - s0, t1 - t0)) break search;
      // A gate for every way that crosses the wall, or one towards the closest street.
      const gates = [];
      sides.forEach((side, k) => {
        for (const { kind, p, w } of ways)
          if (kind === "path") for (let i = 1; i < p.length; i++) {
            const t = meet(side.a, side.b, p[i - 1], p[i]);
            if (t === null) continue;
            // One that crosses at a slant takes a wider gap.
            const run = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * unit,
              square = Math.abs((p[i][0] - p[i - 1][0]) * side.way[1] - (p[i][1] - p[i - 1][1]) * side.way[0]) * unit / run,
              wide = Math.min(Math.max(OPEN, (w + 1.2) / Math.max(0.35, square)), side.l - 1.2),
              s = Math.max(wide / 2 + 0.6, Math.min(side.l - wide / 2 - 0.6, t * side.l));
            if (!gates.some((g) => g.side === k && Math.abs(g.s - s) < (g.wide + wide) / 2 + 0.5)) gates.push({ side: k, s, wide, way: true });
          }
      });
      // A path that runs along the wall, or crosses it at a corner, leaves a part of it in its way.
      const inTheWay = ({ a, b }) => [0, 0.25, 0.5, 0.75, 1].some((t) => {
        const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        return ways.some(({ kind, p, w }) => kind === "path" && foot(p, ...q) * unit < w / 2 + 0.3);
      });
      const open = wallsOf({ sides, gates, on }).filter(inTheWay).map(({ side, from }) => `${side} ${from}`);
      if (open.length * PIECE > most) continue;
      const streets = roads.filter(({ kind }) => kind !== "rail" && kind !== "path");
      if (!gates.length) {
        // Not where another house or the water is right behind it.
        const shut = (side) => [1, BEFORE].some((out) => {
            const q = on(side, side.l / 2, out);
            return wet(...q) || others.some(({ p }) => inside([p], q)) || yards.some((o) => inside([o.ring], q));
          }),
          far = sides.map((side) => (shut(side) ? 1e6 : 0) + Math.min(1e5, ...streets.map(({ p }) => foot(p, ...on(side, side.l / 2, 2)))));
        const k = far.indexOf(Math.min(...far));
        gates.push({ side: Math.max(0, k), s: sides[Math.max(0, k)].l / 2, wide: OPEN, way: false });
      }
      // One goes into a temple through the gate that is closest to a street.
      if (main.known.tag === "temple") {
        const away = ({ side, s }) => Math.min(1e5, ...streets.map(({ p }) => foot(p, ...on(sides[side], s, 2))));
        gates.sort((a, b) => away(a) - away(b));
      }
      const inYard = (x, z, metres) => group.every(({ p }) => !inside([p], [x, z]) && foot([...p, p[0]], x, z) * unit > metres),
        toGates = (q) => Math.min(...gates.map(({ side, s }) => Math.hypot(...on(sides[side], s).map((v, i) => v - q[i]))));
      const corners = [[s0 + 2.2, t0 + 1.7], [s1 - 2.2, t0 + 1.7], [s1 - 2.2, t1 - 1.7], [s0 + 2.2, t1 - 1.7]].map((q) => at(...q))
        .filter((q) => toGates(q) * unit > 4 && ways.every(({ p, w }) => foot(p, ...q) * unit > w / 2 + 2) && inYard(...q, 1.6)).sort((p, q) => toGates(q) - toGates(p));
      // Stepping stones from the first gate straight to the main house, unless another is in the way.
      const gate = gates[0],
        start = on(sides[gate.side], gate.s, -1.6),
        goal = [0, 1].map((k) => main.p.reduce((sum, q) => sum + q[k], 0) / main.p.length),
        long = Math.hypot(goal[0] - start[0], goal[1] - start[1]) * unit,
        steps = [];
      for (let s = 0; s < long; s += 0.95) {
        const q = [0, 1].map((k) => start[k] + ((goal[k] - start[k]) * s) / long);
        if (!inYard(...q, 1.3)) break;
        steps.push(q);
      }
      // Before the hall of a temple stands a pagoda, and a stone lantern beside it, as close to the middle of its front as there is room.
      const temple = main.known.tag === "temple" && !main.known.straw,
        stones = [];
      if (temple) {
        const places = [];
        for (let s = s0 + PAGODA.wall; s <= s1 - PAGODA.wall; s += 0.5) for (let t = t0 + PAGODA.wall; t <= t1 - PAGODA.wall; t += 0.5) {
          const q = at(s, t);
          if (toGates(q) * unit < PAGODA.gate || !inYard(...q, PAGODA.clear) || ways.some(({ p, w }) => foot(p, ...q) * unit < w / 2 + 1.5) || (corners[0] && Math.hypot(q[0] - corners[0][0], q[1] - corners[0][1]) * unit < 3.4)) continue;
          // On the side of the gate rather than behind the hall.
          places.push({ q, far: Math.hypot(q[0] - goal[0], q[1] - goal[1]) + 0.7 * Math.hypot(q[0] - start[0], q[1] - start[1]) });
        }
        places.sort((a, b) => a.far - b.far);
        if (places[0]) stones.push(places[0].q);
        const lantern = places.find(({ q }) => stones[0] && Math.hypot(q[0] - stones[0][0], q[1] - stones[0][1]) * unit >= PAGODA.apart);
        if (lantern) stones.push(lantern.q);
      }
      const trodden = steps.filter((q) => stones.every((o) => Math.hypot(q[0] - o[0], q[1] - o[1]) * unit > 1.6));
      yards.push(bound({ houses: group, main, ring, sides, gates, open, straw: group.every((b) => b.known.straw), jars: corners[0], turn: [ux, uz], steps: trodden, temple, stones, on }, ring, 0.01));
      break search;
    }
  }
  return yards;
}

/** The parts of the wall as { a, b, way, odd, side, from }, between its gates and without those that stand `open`. */
export function wallsOf({ sides, gates, on, open = [] }) {
  return sides.flatMap((side, k) => {
    const gaps = gates.filter((g) => g.side === k).map(({ s, wide }) => [s - wide / 2, s + wide / 2]).sort((a, b) => a[0] - b[0]),
      parts = [];
    let from = 0;
    for (const [a, b] of [...gaps, [side.l, side.l]]) {
      const n = Math.ceil((a - from) / PIECE);
      for (let i = 0; i < n; i++) parts.push({ a: on(side, from + ((a - from) * i) / n), b: on(side, from + ((a - from) * (i + 1)) / n), way: side.way, odd: i % 2, side: k, from: from + ((a - from) * i) / n });
      from = b;
    }
    return parts.filter(({ from }) => !open.includes(`${k} ${from}`));
  });
}

/** Whether a place lies within some metres of a yard, or right before one of its gates. */
export function yardCover(yards, unit) {
  return (x, z, metres = 0) => {
    const far = metres / unit;
    return yards.some(({ ring, box: [x0, x1, z0, z1] }) =>
      x > x0 - far && x < x1 + far && z > z0 - far && z < z1 + far && (inside([ring], [x, z]) || foot([...ring, ring[0]], x, z) <= far)) ||
      yards.some(({ gates, sides, on }) => gates.some(({ side, s }) => {
        const [u, v] = on(sides[side], s, BEFORE / 2);
        return Math.hypot(x - u, z - v) < BEFORE / 2 / unit + far;
      }));
  };
}

/** Paints the swept earth in a rectangle. */
export function paintOldYards(ctx, yards, [x, z, w, d], { unit, detailed }) {
  for (const { ring, box: b, gates, sides, on } of yards) {
    if (b[0] > x + w || b[1] < x || b[2] > z + d || b[3] < z) continue;
    ctx.beginPath();
    ring.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.closePath();
    ctx.fillStyle = earth.swept;
    ctx.fill();
    if (!detailed) continue;
    ctx.save();
    ctx.clip();
    // Darker along the wall, where nobody sweeps, and worn before the gates.
    ctx.strokeStyle = earth.rim;
    ctx.lineWidth = 1.8 / unit;
    ctx.stroke();
    ctx.fillStyle = earth.worn;
    for (const { side, s, wide } of gates) {
      const [u, v] = on(sides[side], s);
      ctx.beginPath();
      ctx.ellipse(u, v, (wide * 1.3) / unit, (wide * 1.3) / unit, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Walls, gates, jars and stepping stones, each drawn where its middle is `own(x, z)`. */
export function addOldYards(batch, yards, { ground, unit, vertical, compact = false }, own) {
  /** A box around x, z, `long` along `way` and `wide` across, in metres; its heights are above `base`. */
  const box = ([x, z], [u, v], long, wide, base, low, high, side, top = side, kind = -1) =>
    batch.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + (u * s * long - v * t * wide) / 2 / unit, z + (v * s * long + u * t * wide) / 2 / unit]),
      base + low * vertical, base + high * vertical, high - low, side, top, kind);
  /** The lower side of tiles that reach over what carries them. */
  const under = ([x, z], [u, v], long, wide, base, y, color) => {
    const [first] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => batch.push(x + (u * s * long - v * t * wide) / 2 / unit, base + y * vertical, z + (v * s * long + u * t * wide) / 2 / unit, 0, -1, 0, color, 0, 0, -1));
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const levelAt = (q, r) => Math.max(...[[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => ground(q[0] + a / unit, q[1] + b / unit)));
  /** Three storeys of granite on two bases, each smaller than the one below, with roofs as thin as slabs. */
  function stonePagoda(q, way) {
    const base = levelAt(q, 1.1),
      put = (wide, low, high, color = C.granite) => box(q, way, wide, wide, base, low, high, color);
    put(2.2, -1, 0.2, C.shade); // deep enough for a yard on a steep slope
    put(1.8, 0.2, 0.75);
    put(2, 0.75, 0.88, C.shade);
    put(1.45, 0.88, 1.5);
    put(1.7, 1.5, 1.62, C.shade);
    let y = 1.62;
    for (const [body, tall, eaves] of [[0.98, 0.95, 1.75], [0.84, 0.42, 1.5], [0.7, 0.36, 1.25]]) {
      put(body, y, y + tall);
      if (!compact) put(body + 0.3, y + tall, y + tall + 0.1, C.shade);
      put(eaves, y + tall + 0.1, y + tall + 0.24);
      put(eaves * 0.68, y + tall + 0.24, y + tall + 0.36);
      y += tall + 0.36;
    }
    put(0.4, y, y + 0.25, C.shade);
    put(0.14, y + 0.25, y + 1, C.shade);
  }
  function stoneLantern(q, way) {
    const base = levelAt(q, 0.4),
      put = (wide, low, high, color = C.granite) => box(q, way, wide, wide, base, low, high, color);
    put(0.85, -0.5, 0.22, C.shade);
    put(0.26, 0.22, 1.05);
    put(0.7, 1.05, 1.2, C.shade);
    box(q, way, 0.46, 0.46, base, 1.2, 1.72, C.flame, C.granite, LIT); // its fire box shines at night
    put(0.95, 1.72, 1.88);
    put(0.5, 1.88, 2.05);
    put(0.2, 2.05, 2.3, C.shade);
  }
  const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const yard of yards) {
    const { sides, gates, straw, jars, turn, steps, temple, stones: [pagoda, lantern] = [], on } = yard;
    for (const { a, b, way, odd } of (yard.walls ??= wallsOf(yard))) {
      const m = middle(a, b);
      if (!own(...m)) continue;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
        heights = [a, m, b].map((q) => ground(...q)),
        base = Math.max(...heights),
        deep = (Math.min(...heights) - base) / vertical - 0.3,
        stone = C.stone[Math.floor(pick(...m, 1) * 3)],
        proud = 0.02 * odd; // two pieces overlap, and must not lie in one plane
      if (straw) {
        box(m, way, long + 0.3, 0.6 + proud, base, deep, 0.85 + 0.2 * pick(...m, 2), stone, C.stone[Math.floor(pick(...m, 3) * 3)]);
        continue;
      }
      if (compact) box(m, way, long + 0.36, 0.36 + proud, base, deep, 1.6, C.plaster);
      else {
        box(m, way, long + 0.42, 0.42 + proud, base, deep, 0.75, stone);
        box(m, way, long + 0.34, 0.34 + proud, base, 0.75, 1.6, C.plaster);
        box(m, way, long + 0.3, 0.3 + proud, base, 1.76, 1.92, C.ridge);
      }
      box(m, way, long + 0.8, 0.8 + proud, base, 1.6, 1.76 + proud / 2, C.tiles);
      if (!compact) under(m, way, long + 0.8, 0.8 + proud, base, 1.6, C.ridge);
    }
    if (pagoda && own(...pagoda)) stonePagoda(pagoda, turn);
    if (lantern && own(...lantern)) stoneLantern(lantern, turn);
    for (const [n, { side: k, s, wide }] of gates.entries()) {
      const side = sides[k],
        m = on(side, s);
      if (!own(...m)) continue;
      const ends = [-1, 1].map((e) => on(side, s + e * (wide / 2 - 0.05))),
        heights = [...ends, m].map((q) => ground(...q)),
        base = Math.max(...heights),
        deep = (Math.min(...heights) - base) / vertical - 0.3;
      if (temple && !n) {
        // The first gate of a temple is one of two pillars under a heavy roof, painted below its eaves.
        for (const q of ends) box(q, side.way, 0.5, 0.5, base, deep, 3.3, C.post);
        for (const q of ends) box(q, side.way, 0.8, 0.8, base, deep, 0.25, C.granite);
        for (const [more, thick, low, high, color] of [[0.6, 0.36, 2.95, 3.3, C.post], [1.5, 0.9, 3.3, 3.6, C.paint], [2, 1.5, 3.6, 3.85, C.paint], [3, 2.9, 3.85, 4.1, C.tiles], [2.5, 1.8, 4.1, 4.45, C.tiles], [2.1, 0.7, 4.45, 4.85, C.tiles], [1.9, 0.4, 4.85, 5.1, C.ridge]])
          box(m, side.way, wide + more, thick, base, low, high, color);
        under(m, side.way, wide + 3, 2.9, base, 3.85, C.paint);
        continue;
      }
      for (const q of ends) box(q, side.way, 0.3, 0.3, base, deep, straw ? 1.7 : 2.5, C.timber);
      if (straw) continue;
      const across = [-side.way[1], side.way[0]];
      box(m, side.way, wide + 0.3, 0.26, base, 2.25, 2.55, C.timber);
      box(m, side.way, wide + 1.3, 2, base, 2.55, 2.8, C.tiles);
      under(m, side.way, wide + 1.3, 2, base, 2.55, C.timber);
      box(m, side.way, wide + 1.1, 1.2, base, 2.8, 3.05, C.tiles);
      box(m, side.way, wide + 0.9, 0.4, base, 3.05, 3.3, C.ridge);
      // Both leaves stand open towards the yard.
      if (!compact) for (const e of [-1, 1]) box(on(side, s + e * (wide / 2 - 0.25), -0.65), across, 1.2, 0.08, base, 0.1, 2.15, C.door);
    }
    if (compact) continue;
    for (const q of steps) if (own(...q)) {
      const size = 0.55 + 0.2 * pick(...q, 4);
      box(q, turn, size, size * 0.8, ground(...q), -0.1, 0.07, C.step);
    }
    if (!jars || !own(...jars)) continue;
    const at = (s, t) => [jars[0] + (turn[0] * s - turn[1] * t) / unit, jars[1] + (turn[1] * s + turn[0] * t) / unit],
      level = Math.max(...[[-1.6, -1], [1.6, -1], [1.6, 1], [-1.6, 1]].map((q) => ground(...at(...q))));
    box(jars, turn, 3.4, 2, level, -0.6, 0.18, C.stone[1]);
    for (let i = 0; i < 7; i++) {
      const [x, z] = at(-1.2 + 0.8 * (i % 4) + (i > 3 ? 0.4 : 0), i > 3 ? 0.4 : -0.45),
        big = (i > 3 ? 0.62 : 0.95) * (0.85 + 0.3 * pick(x, z, 5)),
        glaze = C.jars[Math.floor(pick(x, z, 6) * 3)];
      for (const [r, low, high] of [[0.27, 0, 0.25], [0.38, 0.25, 0.72], [0.3, 0.72, 0.9]])
        batch.add(Array.from({ length: 7 }, (_, n) => [x + (r * big * Math.cos((n * 2 * Math.PI) / 7)) / unit, z + (r * big * Math.sin((n * 2 * Math.PI) / 7)) / unit]),
          level + (0.18 + low * big) * vertical, level + (0.18 + high * big) * vertical, (high - low) * big, glaze, glaze, -1);
    }
  }
}
