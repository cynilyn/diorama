// Driving ranges: a field of turf within green nets on tall steel poles, with a house of open bays
// at one end. The plan has the outline, and the house if it stands in a certain place.

import * as T from "three";
import { inside } from "./block-paving.js";
import { addBar } from "./bars.js";
import { sizeOf } from "./plan-geometry.js";

const AT = 7, // metres from a wall within which a side of the field is that of its house
  LEAST = 45, // metres of a field
  SPAN = 11, // metres between two poles
  DEEP = 9, // metres, of a house that the plan does not have
  LANE = 10, // metres from a side to the middle of a street that runs along it
  VERGE = 2.5, // metres from such a street to the nets
  STOREY = 3.6,
  TREAD = { high: 0.18, deep: 0.3 },
  TARGETS = [0.35, 0.52, 0.7, 0.86]; // shares of the way to the far end
const tones = {
  turf: "#4f9853", band: "#5fab5f", ring: "#e9eee0", target: "#9ad07a", edge: "#86a05f",
};
const steel = new T.Color("#8f9a98"),
  slab = new T.Color("#d9dad2"),
  floor = new T.Color("#4d8a5b"),
  back = new T.Color("#eceae0"),
  pane = new T.Color("#6f8c99"),
  plinth = new T.Color("#7d8a86");

/** How far a place is from a line. */
function offLine(p, [x, z]) {
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [[a, b], [c, d]] = [p[i - 1], p[i]],
      l2 = (c - a) ** 2 + (d - b) ** 2 || 1,
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l2));
    best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)));
  }
  return best;
}
/** Metres from a place to an outline, 0 within it. */
const away = (p, q, unit) => (inside([p], q) ? 0 : offLine([...p, p[0]], q) * unit);

/** The outline without points that hardly bend it, from +x to +z. */
function plain(p, unit) {
  const ring = p.filter(([x, z], i) => {
    const [a, b] = p[(i + p.length - 1) % p.length],
      [c, d] = p[(i + 1) % p.length],
      l = Math.hypot(c - a, d - b) || 1;
    return (Math.abs((x - a) * (d - b) - (z - b) * (c - a)) / l) * unit > 1;
  });
  const area = ring.reduce((sum, [x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    return sum + x * b - a * z;
  }, 0);
  return area < 0 ? ring.reverse() : ring;
}

/**
 * The outline without what a street takes that runs along one of its sides, as the map often draws
 * the whole plot of a range up to the middle of its streets.
 */
function besideLanes(p, lanes, unit) {
  const moves = p.map((a, i) => {
    const b = p[(i + 1) % p.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      n = Math.max(2, Math.ceil((l * unit) / 8));
    let [most, along] = [0, 0];
    for (let k = 0; k < n; k++) {
      const [x, z] = [a[0] + (u * l * (k + 0.5)) / n, a[1] + (v * l * (k + 0.5)) / n];
      let own = 0;
      for (const { p: q, w } of lanes)
        for (let j = 1; j < q.length; j++) {
          const [dx, dz] = [q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1]],
            across = (dx * u + dz * v) / (Math.hypot(dx, dz) || 1),
            // Where the line through this place, square to the side, meets the street.
            t = ((x - q[j - 1][0]) * u + (z - q[j - 1][1]) * v) / (dx * u + dz * v || Infinity);
          if (Math.abs(across) < 0.94 || t < 0 || t > 1) continue;
          const into = ((q[j - 1][1] + dz * t - z) * u - (q[j - 1][0] + dx * t - x) * v) * unit;
          if (Math.abs(into) < LANE) own = Math.max(own, into + w / 2 + VERGE);
        }
      if (own > 0) along++;
      most = Math.max(most, own);
    }
    return { a: [a[0] - (v * most) / unit, a[1] + (u * most) / unit], u, v, moved: along > 0.4 * n ? most : 0, from: a };
  });
  if (moves.every(({ moved }) => !moved)) return p;
  // Where two sides meet after that.
  return moves.map((s, i) => {
    const r = moves.at(i - 1),
      turn = r.u * s.v - r.v * s.u,
      [o, q] = [r, s].map((side) => (side.moved ? side.a : side.from));
    if (Math.abs(turn) < 0.2) return q;
    const t = ((q[0] - o[0]) * s.v - (q[1] - o[1]) * s.u) / turn;
    return [o[0] + r.u * t, o[1] + r.v * t];
  });
}

/**
 * The driving ranges of the outlines `ranges`, { p } each, with the sides that nets stand on. One
 * that is mostly built over is no field.
 * No net hangs across one of the `roads`: `open` tells those of the pieces of a side between poles.
 */
export function planRanges(ranges, buildings, unit, roads = []) {
  return ranges.flatMap((range) => {
    const [x0, x1, z0, z1] = range.box,
      lanes = roads.filter(({ box: b, kind, sunk }) =>
        kind !== "path" && !sunk && b[0] < x1 && b[1] > x0 && b[2] < z1 && b[3] > z0);
    let p = plain(range.p, unit);
    if (p.length < 3) return [];
    p = besideLanes(p, lanes, unit);
    const walls = buildings.filter(({ box: b }) => b[0] < x1 && b[1] > x0 && b[2] < z1 && b[3] > z0);
    const built = walls.filter((b) => inside([p], middle(b.p))).reduce((sum, b) => sum + sizeOf(b.p), 0);
    if (built > 0.4 * sizeOf(p)) return [];
    const c = middle(p);
    const crossed = (q) => lanes.some((road) => offLine(road.p, q) * unit < road.w / 2 + 1);
    const sides = p.map((a, i) => {
      const b = p[(i + 1) % p.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
        n = Math.max(2, Math.ceil(l / 6)),
        at = Array.from({ length: n }, (_, k) => [0, 1].map((j) => a[j] + ((b[j] - a[j]) * (k + 0.5)) / n));
      return { a, b, l, m: at[n >> 1], housed: at.filter((q) => walls.some((w) => away(w.p, q, unit) < AT)).length / n };
    });
    // Whoever plays looks along the field, so the house is at a side that is no longer than that.
    const reach = (s) => Math.max(...p.map((q) => ((q[0] - s.m[0]) * (s.b[1] - s.a[1]) - (q[1] - s.m[1]) * (s.b[0] - s.a[0])) / -s.l)) * unit * unit;
    const tips = sides.filter((s) => s.l > 14 && reach(s) > 0.9 * s.l),
      widest = Math.max(...tips.map(({ l }) => l));
    // Nets go apart from each other toward the house rather than away from it.
    const front = tips.map((s) => ({ s, worth: s.housed + (1.4 * s.l) / widest }))
      .sort((a, b) => b.worth - a.worth)[0]?.s;
    if (!front) return [];
    const long = reach(front);
    if (long < LEAST) return [];
    const tall = Math.max(16, Math.min(32, 10 + 0.14 * long)),
      u = [-(front.b[1] - front.a[1]), front.b[0] - front.a[0]].map((n) => (n / front.l) * unit); // into the field
    const nets = sides.filter((s) => s !== front && s.housed < 0.7).map((s) => {
      const posts = postsOf(s.l),
        at = (metres) => [0, 1].map((k) => s.a[k] + ((s.b[k] - s.a[k]) * metres) / s.l);
      return { ...s, posts, open: posts.slice(1).map((to, i) =>
        [0, 0.25, 0.5, 0.75, 1].some((t) => crossed(at(posts[i] + (to - posts[i]) * t)))) };
    });
    return [{ p, box: range.box, c, front, u, long, tall, house: front.housed < 0.35, nets }];
  });
}
const middle = (p) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);

const heart = ([x0, x1, z0, z1]) => [(x0 + x1) / 2, (z0 + z1) / 2];
const extent = (p) => [0, 1].map((k) => Math.max(...p.map((q) => q[k])) - Math.min(...p.map((q) => q[k])));
/** Whether the map has a whole driving range as one building. Boxes may have margins of any size. */
export const isRange = (b, ranges, unit) => ranges.some(({ p, box }) => {
  const [m, o] = [heart(box), heart(b.box)];
  if (Math.hypot(m[0] - o[0], m[1] - o[1]) * unit > 10) return false;
  const own = extent(p),
    [s, t] = [sizeOf(p), sizeOf(b.p)];
  return extent(b.p).every((l, k) => Math.abs(l - own[k]) * unit < 30) && Math.min(s, t) > 0.7 * Math.max(s, t);
});

/** Whether something at a place, `r` units wide, would reach into one of the `ranges`. */
export const inRange = (ranges, x, z, r, unit) => ranges.some(({ p, box: b }) =>
  x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r && away(p, [x, z], unit) <= r * unit);

/** The field of each of the `ranges` of planRanges() within a rectangle. */
export function paintRanges(ctx, ranges, [x, z, w, d], { unit, detailed }) {
  const trace = (p) => {
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.closePath();
  };
  for (const { p, box: b, front, u, long } of ranges) {
    if (b[0] > x + w || b[1] < x || b[2] > z + d || b[3] < z) continue;
    trace(p);
    ctx.lineJoin = "round";
    ctx.lineWidth = 3 / unit;
    ctx.strokeStyle = tones.edge;
    ctx.stroke();
    ctx.fillStyle = tones.turf;
    ctx.fill();
    if (!detailed) continue;
    const v = [-u[1], u[0]],
      at = (s, t) => [front.m[0] + (u[0] * s + v[0] * t) / unit, front.m[1] + (u[1] * s + v[1] * t) / unit];
    ctx.save();
    trace(p);
    ctx.clip();
    ctx.fillStyle = tones.band;
    for (let s = 0; s < long; s += 24) {
      trace([at(s, -200), at(s + 12, -200), at(s + 12, 200), at(s, 200)]);
      ctx.fill();
    }
    for (const share of TARGETS) {
      const [q, r] = [at(share * long, 0), Math.min(6, front.l / 9) / unit];
      for (const [size, tone] of [[r, tones.ring], [r * 0.88, tones.target], [r * 0.2, tones.ring]]) {
        ctx.beginPath();
        ctx.arc(...q, size, 0, 7);
        ctx.fillStyle = tone;
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/** The poles along a side in metres from its beginning. */
const postsOf = (l) => {
  const n = Math.max(1, Math.round(l / SPAN));
  return Array.from({ length: n + 1 }, (_, i) => (i / n) * l);
};

/** Poles, beams and the house of a range, as solid parts. */
export function addRange(batch, range, { ground, unit, vertical }) {
  const bar = (a, b, metres) => addBar(batch, a, b, metres / unit, steel);
  const tops = netTops(range, ground, vertical);
  for (const { a, b, l, posts, open } of range.nets) {
    /** A place on the net, at a share of its height. */
    const at = (s, share) => {
      const [x, z] = [0, 1].map((k) => a[k] + ((b[k] - a[k]) * s) / l),
        y = ground(x, z);
      return [x, y + (tops(x, z) - y) * share, z];
    };
    posts.forEach((s, i) => {
      if ((open[i - 1] ?? true) && (open[i] ?? true)) return;
      const foot = at(s, 0);
      foot[1] -= 0.01;
      bar(foot, at(s, 1), 0.55);
      if (i && !open[i - 1]) for (const share of [1, 0.52]) bar(at(posts[i - 1], share), at(s, share), 0.22);
    });
  }
  if (!range.house) return;
  // Three storeys of open bays: slabs, a wall behind and walls at both ends.
  const { a, b, l } = range.front,
    e = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    [m, n] = range.u,
    put = (s, t) => [a[0] + e[0] * s + (m * t) / unit, a[1] + e[1] * s + (n * t) / unit],
    below = [0, 0.5, 1].flatMap((share) => [0, DEEP].map((t) => ground(...put(share * l, t)))),
    foot = Math.max(...below), // the lowest floor is above the slope that it stands on
    base = Math.min(...below) - foot - 0.01;
  const block = (s0, s1, t0, t1, y0, y1, wall, roof) => batch.add(
    [put(s0, t0), put(s1, t0), put(s1, t1), put(s0, t1)], foot + y0 * vertical, foot + y1 * vertical, y1 - y0, wall, roof, -1);
  const storeys = l > 40 ? 3 : 2,
    under = base / vertical;
  block(0, l, 0, 1.2, under, storeys * STOREY + 1, back, slab);
  // People come to it from behind: a foot of stone, a row of windows on each floor, and the way in under a roof.
  block(0, l, -0.12, 0, under, 0.9, plinth, plinth);
  const bays = Math.max(3, Math.round(l / 5)),
    middle = Math.floor(bays / 2),
    /** Metres from the ground behind a bay up to the lowest floor. */
    rise = (k) => Math.max(0, (foot - ground(...put(((k + 0.5) * l) / bays, -1.5))) / vertical),
    // On a slope they come in where the ground is highest.
    door = Array.from({ length: bays }, (_, k) => k).sort((m, n) => Math.round(rise(m) / 0.15) - Math.round(rise(n) / 0.15) || Math.abs(m - middle) - Math.abs(n - middle))[0];
  for (let i = 0; i < storeys; i++)
    for (let k = 0; k < bays; k++) {
      const s = ((k + 0.5) * l) / bays,
        way = !i && k === door;
      block(s - 1.5, s + 1.5, way ? -0.2 : -0.08, 0, i * STOREY + (way ? 0 : 1.1), i * STOREY + 2.7, pane, slab);
      if (!way) continue;
      block(s - 2.4, s + 2.4, -2.2, 0, 2.9, 3.15, slab, slab);
      let steps = 0,
        up = rise(k);
      // The land may go on falling below the steps.
      for (let more = up > 0.1; more; more = steps < 24 && up / steps > TREAD.high) up = (foot - ground(...put(s, -1.4 - steps++ * TREAD.deep))) / vertical;
      for (let n = 0; n < steps; n++) block(s - 1.8, s + 1.8, -1.4 - n * TREAD.deep, n ? -1.4 - (n - 1) * TREAD.deep : -0.12, -up - 0.4, -(n * up) / steps, plinth, slab);
    }
  for (let i = 0; i <= storeys; i++) block(0, l, 1.2, DEEP, i ? i * STOREY - 0.4 : under, i * STOREY, slab, i === storeys ? slab : floor);
  for (const s of [0, l - 0.5]) block(s, s + 0.5, 1.2, DEEP, 0, storeys * STOREY, back, slab);
}
/**
 * Where the nets of a range end at a place. All of them do so on one level, above the middle of the
 * field, but on a slope no pole is less than 0.6 or more than 1.4 times as high as the others.
 */
function netTops({ nets, tall }, ground, vertical) {
  const levels = nets.flatMap(({ a, b, m }) => [a, m, b]).map((q) => ground(...q)).sort((m, n) => m - n),
    level = levels[levels.length >> 1] + tall * vertical;
  return (x, z) => {
    const y = ground(x, z);
    return Math.max(y + 0.6 * tall * vertical, Math.min(y + 1.4 * tall * vertical, level));
  };
}

/** The nets of all ranges as one mesh, or null. */
export function rangeNets(ranges, { ground, vertical }) {
  const position = [],
    index = [];
  for (const range of ranges) {
    const tops = netTops(range, ground, vertical);
    for (const { a, b, l, posts, open } of range.nets) {
      const n = position.length / 3;
      for (const s of posts) {
        const [x, z] = [0, 1].map((k) => a[k] + ((b[k] - a[k]) * s) / l);
        position.push(x, ground(x, z), z, x, tops(x, z), z);
      }
      for (let i = 0; i + 1 < posts.length; i++) {
        if (open[i]) continue;
        const k = n + 2 * i;
        index.push(k, k + 1, k + 3, k, k + 3, k + 2);
      }
    }
  }
  if (!index.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  // Lit from above on both sides, as light comes through.
  g.setAttribute("normal", new T.Float32BufferAttribute(position.map((_, i) => Number(i % 3 === 1)), 3));
  g.setIndex(index);
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial({
    color: "#38a08c", transparent: true, opacity: 0.36, side: T.DoubleSide, depthWrite: false,
  }));
  mesh.name = "nets";
  mesh.renderOrder = 2;
  return mesh;
}
