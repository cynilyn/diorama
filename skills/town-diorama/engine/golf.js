// The parts of golf courses: fairways, greens, bunkers and tees, painted into the ground.
// A plan may have fairways alone. Where the green of one is missing, a rule stands in: it lies at the wider end, with two bunkers in front of it, the tees at the other
// one, and the cart path along the side with more room. Pure geometry but for paintGolf().

import { Color } from "three";
import { addBar } from "./bars.js";
import { inside } from "./block-paving.js";
import { sizeOf } from "./plan-geometry.js";

const tones = {
  rough: "#6f9b48", mown: "#7fae52", band: "#a5cf73", collar: "#74a94c", green: "#93cd6c",
  lip: "#8d9a5c", sand: "#ddcfa4", tee: "#8dbd5e", path: "#c9c5bb",
};
const NEAR = 45, // metres from an end of a fairway within which a mapped green is its own
  LEAST = 60, // metres of a fairway that gets a green
  END = 30, // metres of an end that tell how wide it is
  SET = 17, // metres from the end to the middle of a green
  BAND = 7, // metres of one pass of the mower
  ASIDE = 3.5; // metres from the edge of a fairway to the middle of its cart path

/** A number from 0 to 1 that a place always has. */
const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** An outline with its corners cut again and again, as nothing on a course has any. */
export function rounded(p) {
  let ring = p;
  for (let n = 0; n < 3; n++)
    ring = ring.flatMap(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      return [[a * 0.75 + c * 0.25, b * 0.75 + d * 0.25], [a * 0.25 + c * 0.75, b * 0.25 + d * 0.75]];
    });
  return ring;
}

/** The two points of an outline that lie furthest apart, by their numbers. */
function ends(p) {
  let best = [0, 0],
    most = -1;
  for (let i = 0; i < p.length; i++)
    for (let k = 0; k < i; k++) {
      const d = Math.hypot(p[i][0] - p[k][0], p[i][1] - p[k][1]);
      if (d > most) [most, best] = [d, [k, i]];
    }
  return best;
}

/** How wide an outline is on average within `reach` of one of its points, along the way to `to`. */
function widthAt(p, from, to, reach) {
  const l = Math.hypot(to[0] - from[0], to[1] - from[1]),
    [u, v] = [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
  // The part before a line across, cut as a convex half plane.
  const depth = ([x, z]) => (x - from[0]) * u + (z - from[1]) * v - reach,
    part = [];
  p.forEach((q, i) => {
    const o = p[(i + 1) % p.length],
      [a, b] = [depth(q), depth(o)];
    if (a <= 0) part.push(q);
    if (a * b < 0) part.push([0, 1].map((k) => q[k] + ((o[k] - q[k]) * a) / (a - b)));
  });
  return part.length > 2 ? sizeOf(part) / reach : 0;
}

/** A soft shape around a place, `long` by `wide` in units along `u`, `v`. */
function blob([x, z], [u, v], long, wide, salt) {
  return Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * 2 * Math.PI,
      r = 1 + 0.16 * Math.sin(2 * a + 6.3 * pick(x, z, salt)) + 0.09 * Math.sin(3 * a + 6.3 * pick(z, x, salt)),
      [s, t] = [Math.cos(a) * long * r, Math.sin(a) * wide * r];
    return [x + s * u - t * v, z + s * v + t * u];
  });
}

/** A line beside an open chain of points, `off` to its right. */
function beside(chain, off) {
  return chain.map((q, i) => {
    const a = chain[Math.max(0, i - 1)],
      b = chain[Math.min(chain.length - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - ((b[1] - a[1]) / l) * off, q[1] + ((b[0] - a[0]) / l) * off];
  });
}

/**
 * All that is painted of the mapped parts `golf`, each { part, p, box }, with what is missing of
 * them. `free(x, z)` tells whether a cart path may lie there.
 */
export function planGolf(golf, unit, bound, free = () => true) {
  const list = golf.map((o) => bound({ ...o, p: o.part === "tee" ? o.p : rounded(o.p) }, o.p, 0.05)),
    greens = golf.filter(({ part }) => part === "green").map(({ p }) => p),
    paths = [];
  const add = (part, p) => list.push(bound({ part, p, guess: true }, p, 0.05));
  for (const { p, part } of golf) {
    if (part !== "fairway") continue;
    const tips = ends(p),
      l = Math.hypot(p[tips[0]][0] - p[tips[1]][0], p[tips[0]][1] - p[tips[1]][1]);
    if (l * unit < LEAST) continue;
    const near = tips.map((i) => greens.some((ring) =>
      inside([ring], p[i]) || ring.some(([x, z]) => Math.hypot(x - p[i][0], z - p[i][1]) * unit < NEAR)));
    const wide = tips.map((i, n) => widthAt(p, p[i], p[tips[1 - n]], END / unit)),
      last = near[0] !== near[1] ? Number(near[1]) : Number(wide[1] > wide[0]),
      [tip, start] = [p[tips[last]], p[tips[1 - last]]],
      along = [(tip[0] - start[0]) / l, (tip[1] - start[1]) / l];
    /** Metres before an end, and to the right of the way to the green. */
    const at = ([x, z], back, side) => [
      x - (along[0] * back + along[1] * side) / unit, z - (along[1] * back - along[0] * side) / unit];
    if (!near[0] && !near[1]) {
      const middle = at(tip, SET, 0),
        size = Math.min(12.5, Math.max(8, wide[last] * unit * 0.36));
      if (inside([p], middle)) {
        add("green", blob(middle, along, (size + 1.5) / unit, size / unit, 1));
        for (const side of [-1, 1]) {
          const [back, off] = [SET + 6 + 9 * pick(...middle, side + 3), size + 7],
            q = at(tip, back, side * off);
          if (inside([p], q)) add("bunker", blob(q, along, (5 + 3 * pick(...q, 5)) / unit, 3.6 / unit, 2));
        }
      }
      const tee = at(start, -9, 0);
      if (inside([p], tee))
        for (const [back, side] of [[0, 0], [-15, 3]]) {
          const o = at(tee, back, side);
          add("tee", [[-5, -4], [5, -4], [5, 4], [-5, 4]].map(([s, t]) => at(o, s, t)));
        }
    }
    // Along the side of the outline that leaves more room.
    const [i, k] = tips,
      chains = [p.slice(i, k + 1), [...p.slice(k), ...p.slice(0, i + 1)]],
      side = sizeOf(p) && turns(p) > 0 ? -1 : 1;
    const ways = chains.map((chain) => {
      const way = beside(soft(chain), (side * ASIDE) / unit);
      return { way, open: way.filter(([x, z]) => free(x, z)).length / way.length };
    });
    const best = ways[Number(ways[1].open > ways[0].open)];
    if (best.open > 0.8) paths.push(bound({ p: best.way }, best.way, 0.05));
  }
  return { list, paths };
}

/** Positive for an outline that goes from +x to +z. */
const turns = (p) => p.reduce((sum, [x, z], i) => {
  const [a, b] = p[(i + 1) % p.length];
  return sum + x * b - a * z;
}, 0);

/** An open chain with its corners cut like those of rounded(). */
function soft(chain) {
  let way = chain;
  for (let n = 0; n < 3; n++)
    way = [way[0], ...way.slice(1).flatMap((q, i) => {
      const o = way[i];
      return [0.25, 0.75].map((t) => [o[0] + (q[0] - o[0]) * t, o[1] + (q[1] - o[1]) * t]);
    }), way.at(-1)];
  return way;
}

const ORDER = ["fairway", "tee", "green", "bunker"];

/** Paints the `plan` of planGolf() within a rectangle. */
export function paintGolf(ctx, { list, paths }, [x, z, w, d], { unit, scale, detailed }) {
  const seen = ({ box: b }) => b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z;
  const trace = (p, close) => {
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    if (close) ctx.closePath();
  };
  const fill = (p, tone, edge, metres) => {
    trace(p, true);
    if (edge) {
      ctx.lineWidth = (2 * metres) / unit;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
    ctx.fillStyle = tone;
    ctx.fill();
  };
  ctx.lineJoin = ctx.lineCap = "round";
  if (detailed)
    for (const { p } of paths.filter(seen)) {
      trace(p, false);
      ctx.lineWidth = 2.6 / unit;
      ctx.strokeStyle = tones.path;
      ctx.stroke();
    }
  const parts = list.filter(seen).sort((a, b) => ORDER.indexOf(a.part) - ORDER.indexOf(b.part));
  for (const { part, p, box } of parts) {
    if (part === "fairway") {
      fill(p, tones.mown, tones.rough, 3);
      if (!detailed || (BAND / unit) * scale < 1.5) continue;
      const [i, k] = ends(p),
        l = Math.hypot(p[k][0] - p[i][0], p[k][1] - p[i][1]),
        [u, v] = [(p[k][0] - p[i][0]) / l, (p[k][1] - p[i][1]) / l],
        reach = Math.hypot(box[1] - box[0], box[3] - box[2]),
        step = (2 * BAND) / unit;
      ctx.save();
      trace(p, true);
      ctx.clip();
      ctx.globalAlpha = 0.2;
      ctx.strokeStyle = tones.band;
      ctx.lineWidth = BAND / unit;
      ctx.lineCap = "butt";
      ctx.beginPath();
      for (let t = -Math.ceil(reach / step) * step; t < reach; t += step) {
        ctx.moveTo(p[i][0] - v * t - u * reach, p[i][1] + u * t - v * reach);
        ctx.lineTo(p[i][0] - v * t + u * 2 * reach, p[i][1] + u * t + v * 2 * reach);
      }
      ctx.stroke();
      ctx.restore();
    } else if (part === "green") fill(p, tones.green, tones.collar, 2.2);
    else if (part === "bunker") fill(p, tones.sand, tones.lip, 0.7);
    else fill(p, tones.tee, tones.collar, 1.2);
  }
}

const greensIn = (list, [x, z, w, d]) => list.filter(({ part }) => part === "green")
  .map(({ p }) => ({ p, c: [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length) }))
  .filter(({ c }) => c[0] >= x && c[0] < x + w && c[1] >= z && c[1] < z + d);

/** Who plays: four people on every third green, with their cart beside it. */
export function golfers(list, rect, { unit, ground, wet = () => false }) {
  const people = [],
    carts = [],
    hazards = list.filter(({ part }) => part !== "fairway");
  for (const { p, c } of greensIn(list, rect)) {
    if (pick(...c, 11) > 0.34) continue;
    const turn = pick(...c, 12) * 2 * Math.PI,
      reach = Math.sqrt(sizeOf(p) / Math.PI);
    for (let i = 0; i < 4; i++) {
      const a = turn + (i - 1.5) * 0.5 + pick(...c, 20 + i) * 0.3,
        r = reach * (0.42 + 0.3 * pick(...c, 30 + i));
      const [x, z] = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
      people.push({
        x, z, y: ground(x, z),
        ux: -Math.cos(a), uz: -Math.sin(a), walking: i === 3, look: pick(...c, 40 + i), size: 1,
      });
    }
    // The cart waits around the green where there is neither water, sand nor a tee.
    const far = reach + 7 / unit,
      way = [0, 1, -1, 2, -2, 3, -3, 4].map((k) => turn + (k * Math.PI) / 4).find((a) => {
        const q = [c[0] + Math.cos(a) * far, c[1] + Math.sin(a) * far];
        return !wet(...q) && !hazards.some((o) => inside([o.p], q));
      });
    if (way === undefined) continue;
    carts.push({ x: c[0] + Math.cos(way) * far, z: c[1] + Math.sin(way) * far, ux: -Math.sin(way), uz: Math.cos(way) });
  }
  return { people, carts };
}

const flagTones = ["#d8412f", "#f0c419", "#f4f1e6"].map((hex) => new Color(hex)),
  pole = new Color("#f2f0e4"),
  cart = new Color("#eef0ea"),
  seat = new Color("#5d655f");

/** The flag in every green within a rectangle, and the `carts` of golfers(). */
export function addFlags(batch, list, rect, { ground, unit, vertical, carts }) {
  for (const { c: [x, z] } of greensIn(list, rect)) {
    const y = ground(x, z),
      a = pick(x, z, 9) * 2 * Math.PI,
      [u, v] = [Math.cos(a) / unit, Math.sin(a) / unit],
      tone = flagTones[Math.floor(pick(x, z, 10) * 3)];
    addBar(batch, [x, y, z], [x, y + 2.6 * vertical, z], 0.09 / unit, pole);
    // A flag has two sides.
    for (const side of [1, -1]) {
      const n = [-v * side * unit, 0, u * side * unit],
        k = [[0, 2.55], [0.95, 2.25], [0, 1.9]].map(([s, h]) => batch.push(x + u * s, y + h * vertical, z + v * s, ...n, tone, 0, 0, -1))[0];
      batch.index.push(k, ...(side > 0 ? [k + 1, k + 2] : [k + 2, k + 1]));
    }
  }
  for (const { x, z, ux, uz } of carts) {
    const y = ground(x, z),
      at = (s, t) => [x + (ux * s - uz * t) / unit, z + (uz * s + ux * t) / unit],
      block = (s0, s1, half, y0, y1, tone) => batch.add(
        [at(s0, -half), at(s1, -half), at(s1, half), at(s0, half)], y + y0 * vertical, y + y1 * vertical, y1 - y0, tone, tone, -1);
    block(-1.6, 1.6, 0.6, 0.25, 0.7, cart);
    for (const s of [-0.9, 0.3]) block(s, s + 0.35, 0.55, 0.7, 1.15, seat);
    block(-1.4, 1.2, 0.65, 1.85, 1.95, cart);
    for (const [s, t] of [[-1.3, 0.55], [-1.3, -0.55], [1.1, 0.55], [1.1, -0.55]]) {
      const [a, b] = at(s, t);
      addBar(batch, [a, y + 0.6 * vertical, b], [a, y + 1.86 * vertical, b], 0.07 / unit, seat);
    }
  }
}
